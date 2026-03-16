import type { AdoConfig, TeamMember } from "@/lib/ado/types";
import type { AiScoreResult } from "@/lib/ai/types";
import { getTeamMembers, findTeamByName } from "@/lib/ado/teams";
import { getPullRequests } from "@/lib/ado/pullRequests";
import { fetchCommitDiffs } from "@/lib/ai/fetchCommitDiffs";
import { scoreAiLikelihood } from "@/lib/ai/scorer";

export interface ScoredCommit {
  commitId: string;
  repoName: string;
  author: string;
  authorId: string;
  date: string;
  message: string;
  score: AiScoreResult;
}

export interface OrchestrateResult {
  teamName: string;
  teamId: string;
  scoredCommits: ScoredCommit[];
  totalCommitsAnalyzed: number;
}

export async function orchestrateAiScoring(
  config: AdoConfig,
  teamName: string,
  from: Date,
): Promise<OrchestrateResult> {
  // Fetch team info, members, and PRs in parallel
  const [team, members, allPRs] = await Promise.all([
    findTeamByName(config, teamName),
    getTeamMembers(config, teamName),
    getPullRequests(config, from),
  ]);

  // Build member lookup by lowercase uniqueName
  const memberMap = new Map<string, TeamMember>();
  for (const m of members) {
    memberMap.set(m.uniqueName.toLowerCase(), m);
  }

  // Filter PRs to team members
  const teamPRs = allPRs.filter((pr) =>
    memberMap.has(pr.createdBy.uniqueName.toLowerCase()),
  );

  // Fetch commit diffs for team PRs
  const commitsWithDiffs = await fetchCommitDiffs(config, teamPRs);

  // Build author lookup from PR createdBy (has id + uniqueName)
  const authorLookup = new Map<string, { id: string; displayName: string }>();
  for (const pr of teamPRs) {
    const key = pr.createdBy.uniqueName.toLowerCase();
    if (!authorLookup.has(key)) {
      // Cross-reference with team member for authorId
      const member = memberMap.get(key);
      authorLookup.set(key, {
        id: member?.id ?? pr.createdBy.id,
        displayName: member?.displayName ?? pr.createdBy.displayName,
      });
    }
  }

  // Score each commit
  const scoredCommits: ScoredCommit[] = [];
  for (const commit of commitsWithDiffs) {
    const score = await scoreAiLikelihood(commit.addedLines, commit.message);

    // Find author identity — match commit author against PR authors
    const authorKey = findAuthorKey(commit.author, authorLookup, memberMap);
    const lookupInfo = authorKey ? authorLookup.get(authorKey) : undefined;
    const memberInfo = authorKey ? memberMap.get(authorKey) : undefined;
    const authorInfo = lookupInfo
      ?? (memberInfo ? { id: memberInfo.id, displayName: memberInfo.displayName } : undefined)
      ?? { id: commit.author.toLowerCase(), displayName: commit.author };

    scoredCommits.push({
      commitId: commit.commitId,
      repoName: commit.repoName,
      author: authorInfo.displayName,
      authorId: authorInfo.id,
      date: commit.date,
      message: commit.message,
      score,
    });
  }

  return {
    teamName: team.name,
    teamId: team.id,
    scoredCommits,
    totalCommitsAnalyzed: scoredCommits.length,
  };
}

/** Match a commit author name to a known PR author/member key */
function findAuthorKey(
  commitAuthor: string,
  authorLookup: Map<string, { id: string; displayName: string }>,
  memberMap: Map<string, TeamMember>,
): string | null {
  const lower = commitAuthor.toLowerCase();

  // Direct uniqueName match
  if (authorLookup.has(lower)) return lower;

  // Match by displayName
  for (const [key, info] of authorLookup) {
    if (info.displayName.toLowerCase() === lower) return key;
  }
  for (const [key, member] of memberMap) {
    if (member.displayName.toLowerCase() === lower) return key;
  }

  return null;
}
