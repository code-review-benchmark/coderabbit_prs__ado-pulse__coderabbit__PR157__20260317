import { diffLines } from "diff";
import type { AdoConfig, AdoListResponse, CommitWithDiff, PullRequest } from "@/lib/ado/types";
import { adoFetch, adoFetchText, batchAsync, projectUrl, AdoApiError } from "@/lib/ado/client";
import { readSettings } from "@/lib/settings";
import { logger } from "@/lib/logger";

// ── Code file extensions allowlist ────────────────────────────

const CODE_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".py", ".pyi",
  ".cs",
  ".java", ".kt", ".kts",
  ".go",
  ".rs",
  ".rb",
  ".php",
  ".swift",
  ".c", ".h", ".cpp", ".hpp", ".cc",
  ".scala",
  ".sh", ".bash", ".zsh",
  ".sql",
  ".yaml", ".yml",
  ".json",
  ".xml",
  ".html", ".css", ".scss", ".less",
  ".vue", ".svelte",
]);

export function isCodeFile(path: string): boolean {
  const dot = path.lastIndexOf(".");
  if (dot === -1) return false;
  return CODE_EXTENSIONS.has(path.slice(dot).toLowerCase());
}

// ── Group and filter helpers ──────────────────────────────────

export function groupByRepo(prs: PullRequest[]): Map<string, PullRequest[]> {
  const map = new Map<string, PullRequest[]>();
  for (const pr of prs) {
    const repoId = pr.repository.id;
    const list = map.get(repoId);
    if (list) {
      list.push(pr);
    } else {
      map.set(repoId, [pr]);
    }
  }
  return map;
}

export function filterActiveRepos(
  grouped: Map<string, PullRequest[]>,
  threshold: number,
): Map<string, PullRequest[]> {
  const result = new Map<string, PullRequest[]>();
  for (const [repoId, prs] of grouped) {
    if (prs.length >= threshold) {
      result.set(repoId, prs);
    }
  }
  return result;
}

// ── ADO API response shapes ───────────────────────────────────

interface PrCommit {
  commitId: string;
  author: { name: string; date: string };
  comment: string;
}

interface CommitChange {
  item: { path: string };
  changeType: "add" | "edit" | "delete" | string;
}

interface CommitChangesResponse {
  changeCounts: Record<string, number>;
  changes: CommitChange[];
}

// ── Core implementation ───────────────────────────────────────

function isMergeCommit(message: string): boolean {
  return message.startsWith("Merge");
}

async function fetchFileAtVersion(
  config: AdoConfig,
  repoId: string,
  filePath: string,
  version: string,
  allow404 = false,
): Promise<string | null> {
  const url = projectUrl(
    config,
    `_apis/git/repositories/${repoId}/items?path=${encodeURIComponent(filePath)}&version=${encodeURIComponent(version)}&versionType=commit&api-version=7.1`,
  );
  try {
    return await adoFetchText(config, url);
  } catch (error) {
    if (allow404 && error instanceof AdoApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

async function getAddedLinesForChange(
  config: AdoConfig,
  repoId: string,
  change: CommitChange,
  commitId: string,
): Promise<string[]> {
  if (!isCodeFile(change.item.path)) return [];

  if (change.changeType === "delete") return [];

  try {
    const newContent = await fetchFileAtVersion(config, repoId, change.item.path, commitId);
    if (newContent === null) return [];

    if (change.changeType === "add") {
      return newContent.split("\n");
    }

    // "edit" — diff against parent (allow 404/400 for first commit or unsupported ref)
    let parentContent: string | null = null;
    try {
      parentContent = await fetchFileAtVersion(
        config,
        repoId,
        change.item.path,
        `${commitId}~1`,
        true,
      );
    } catch {
      // Parent ref unsupported (400) or unavailable — treat as new file
    }

    // Parent unavailable means treat entire file as added
    if (parentContent === null) {
      return newContent.split("\n");
    }

    const diffs = diffLines(parentContent, newContent);
    const addedLines: string[] = [];
    for (const part of diffs) {
      if (part.added) {
        addedLines.push(...part.value.split("\n").filter(l => l.length > 0));
      }
    }
    return addedLines;
  } catch {
    // File fetch failed (403, 400, etc.) — skip this file
    return [];
  }
}

export async function fetchCommitDiffs(
  config: AdoConfig,
  teamPRs: PullRequest[],
): Promise<CommitWithDiff[]> {
  if (teamPRs.length === 0) return [];

  const settings = await readSettings();
  const threshold = settings.aiSmells?.activeRepoThreshold ?? 3;

  const grouped = groupByRepo(teamPRs);
  const activeRepos = filterActiveRepos(grouped, threshold);

  const allPRs: PullRequest[] = [];
  for (const prs of activeRepos.values()) {
    allPRs.push(...prs);
  }

  // Fetch commits for each PR (concurrency 5)
  const prTasks = allPRs.map(pr => async (): Promise<CommitWithDiff[]> => {
    try {
      const url = projectUrl(
        config,
        `_apis/git/repositories/${pr.repository.id}/pullRequests/${pr.pullRequestId}/commits?api-version=7.1`,
      );
      const res = await adoFetch<AdoListResponse<PrCommit>>(config, url);

      const commits = res.value.filter(c => !isMergeCommit(c.comment));

      // Fetch changes for each commit (concurrency 3)
      const commitTasks = commits.map(commit => async (): Promise<CommitWithDiff | null> => {
        try {
          const changesUrl = projectUrl(
            config,
            `_apis/git/repositories/${pr.repository.id}/commits/${commit.commitId}/changes?api-version=7.1`,
          );
          const changesRes = await adoFetch<CommitChangesResponse>(config, changesUrl);

          const codeChanges = changesRes.changes.filter(
            c => c.changeType !== "delete" && isCodeFile(c.item.path),
          );

          // Fetch file diffs (concurrency 3)
          const fileTasks = codeChanges.map(change => () =>
            getAddedLinesForChange(config, pr.repository.id, change, commit.commitId),
          );
          const fileResults = await batchAsync(fileTasks, 3);
          const addedLines = fileResults.flat();

          return {
            commitId: commit.commitId,
            repoName: pr.repository.name,
            author: commit.author.name,
            date: commit.author.date,
            message: commit.comment,
            addedLines,
          };
        } catch (err) {
          logger.warn("Skipping commit due to API error", {
            commitId: commit.commitId,
            prId: pr.pullRequestId,
            repo: pr.repository.name,
            error: err instanceof Error ? err.message : String(err),
          });
          return null;
        }
      });

      const commitResults = await batchAsync(commitTasks, 3);
      return commitResults.filter((c): c is CommitWithDiff => c !== null);
    } catch (err) {
      logger.warn("Skipping PR due to API error", {
        prId: pr.pullRequestId,
        repo: pr.repository.name,
        error: err instanceof Error ? err.message : String(err),
      });
      return [];
    }
  });

  const results = await batchAsync(prTasks, 5);
  return results.flat();
}
