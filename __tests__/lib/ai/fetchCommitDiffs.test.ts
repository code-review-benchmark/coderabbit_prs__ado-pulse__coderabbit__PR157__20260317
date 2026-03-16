import type { PullRequest, AdoListResponse } from "@/lib/ado/types";
import {
  fetchCommitDiffs,
  groupByRepo,
  filterActiveRepos,
  isCodeFile,
} from "@/lib/ai/fetchCommitDiffs";

// ── Mocks ─────────────────────────────────────────────────────

jest.mock("@/lib/ado/client", () => ({
  adoFetch: jest.fn(),
  adoFetchText: jest.fn(),
  batchAsync: jest.requireActual("@/lib/ado/client").batchAsync,
  projectUrl: jest.fn(
    (_cfg: unknown, path: string) => `https://dev.azure.com/org/proj/${path}`,
  ),
  AdoApiError: jest.requireActual("@/lib/ado/client").AdoApiError,
}));

jest.mock("@/lib/settings", () => ({
  readSettings: jest.fn(),
}));

jest.mock("@/lib/logger", () => ({
  logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { adoFetch, adoFetchText, AdoApiError } from "@/lib/ado/client";
import { readSettings } from "@/lib/settings";
import { logger } from "@/lib/logger";

const mockAdoFetch = adoFetch as jest.MockedFunction<typeof adoFetch>;
const mockAdoFetchText = adoFetchText as jest.MockedFunction<typeof adoFetchText>;
const mockLoggerWarn = logger.warn as jest.MockedFunction<typeof logger.warn>;
const mockReadSettings = readSettings as jest.MockedFunction<typeof readSettings>;

const config = { org: "org", project: "proj", pat: "pat" };

function makePR(overrides: Partial<PullRequest> & { repository: PullRequest["repository"] }): PullRequest {
  return {
    pullRequestId: 1,
    title: "PR",
    createdBy: { id: "u1", displayName: "User", uniqueName: "user@org" },
    creationDate: "2026-01-01",
    closedDate: "2026-01-02",
    reviewers: [],
    workItemRefs: [],
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReadSettings.mockResolvedValue({});
});

// ── isCodeFile ────────────────────────────────────────────────

describe("isCodeFile", () => {
  it("accepts code extensions", () => {
    expect(isCodeFile("/src/index.ts")).toBe(true);
    expect(isCodeFile("/app.py")).toBe(true);
    expect(isCodeFile("service.java")).toBe(true);
    expect(isCodeFile("main.go")).toBe(true);
  });

  it("rejects binary/non-code files", () => {
    expect(isCodeFile("image.png")).toBe(false);
    expect(isCodeFile("archive.zip")).toBe(false);
    expect(isCodeFile("doc.pdf")).toBe(false);
    expect(isCodeFile("noextension")).toBe(false);
  });
});

// ── groupByRepo ───────────────────────────────────────────────

describe("groupByRepo", () => {
  it("groups PRs by repository id", () => {
    const prs = [
      makePR({ pullRequestId: 1, repository: { id: "r1", name: "repo-a" } }),
      makePR({ pullRequestId: 2, repository: { id: "r2", name: "repo-b" } }),
      makePR({ pullRequestId: 3, repository: { id: "r1", name: "repo-a" } }),
      makePR({ pullRequestId: 4, repository: { id: "r3", name: "repo-c" } }),
    ];

    const grouped = groupByRepo(prs);
    expect(grouped.size).toBe(3);
    expect(grouped.get("r1")!.length).toBe(2);
    expect(grouped.get("r2")!.length).toBe(1);
    expect(grouped.get("r3")!.length).toBe(1);
  });
});

// ── filterActiveRepos ─────────────────────────────────────────

describe("filterActiveRepos", () => {
  it("excludes repos below threshold", () => {
    const grouped = new Map<string, PullRequest[]>();
    grouped.set("r1", [
      makePR({ pullRequestId: 1, repository: { id: "r1", name: "repo-a" } }),
      makePR({ pullRequestId: 2, repository: { id: "r1", name: "repo-a" } }),
    ]);
    grouped.set("r2", [
      makePR({ pullRequestId: 3, repository: { id: "r2", name: "repo-b" } }),
      makePR({ pullRequestId: 4, repository: { id: "r2", name: "repo-b" } }),
      makePR({ pullRequestId: 5, repository: { id: "r2", name: "repo-b" } }),
    ]);

    const active = filterActiveRepos(grouped, 3);
    expect(active.size).toBe(1);
    expect(active.has("r2")).toBe(true);
    expect(active.has("r1")).toBe(false);
  });
});

// ── fetchCommitDiffs ──────────────────────────────────────────

describe("fetchCommitDiffs", () => {
  it("returns empty array for empty PR list", async () => {
    const result = await fetchCommitDiffs(config, []);
    expect(result).toEqual([]);
    expect(mockAdoFetch).not.toHaveBeenCalled();
  });

  it("uses threshold from settings", async () => {
    mockReadSettings.mockResolvedValue({
      aiSmells: { activeRepoThreshold: 2 },
    });

    // 2 PRs in one repo — should pass threshold of 2
    const prs = [
      makePR({ pullRequestId: 1, repository: { id: "r1", name: "repo-a" } }),
      makePR({ pullRequestId: 2, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValue({ count: 0, value: [] } as AdoListResponse<unknown>);

    await fetchCommitDiffs(config, prs);
    // adoFetch called for commits (2 PRs)
    expect(mockAdoFetch).toHaveBeenCalledTimes(2);
  });

  it("defaults threshold to 3", async () => {
    mockReadSettings.mockResolvedValue({});

    // Only 2 PRs — should be filtered out with default threshold 3
    const prs = [
      makePR({ pullRequestId: 1, repository: { id: "r1", name: "repo-a" } }),
      makePR({ pullRequestId: 2, repository: { id: "r1", name: "repo-a" } }),
    ];

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toEqual([]);
    expect(mockAdoFetch).not.toHaveBeenCalled();
  });

  it("extracts added lines from new files (add changeType)", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 10, repository: { id: "r1", name: "repo-a" } }),
    ];

    // Fetch commits for PR
    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "abc123", author: { name: "Dev", date: "2026-01-01" }, comment: "Add file" },
      ],
    });

    // Fetch changes for commit
    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Add: 1 },
      changes: [{ item: { path: "/src/new.ts" }, changeType: "add" }],
    });

    // Fetch file content (new file)
    mockAdoFetchText.mockResolvedValueOnce("const x = 1;\nconst y = 2;");

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].commitId).toBe("abc123");
    expect(result[0].addedLines).toEqual(["const x = 1;", "const y = 2;"]);
  });

  it("extracts added lines from edited files (edit changeType)", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 11, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "def456", author: { name: "Dev", date: "2026-01-01" }, comment: "Edit file" },
      ],
    });

    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Edit: 1 },
      changes: [{ item: { path: "/src/existing.ts" }, changeType: "edit" }],
    });

    // New content
    mockAdoFetchText.mockResolvedValueOnce("line1\nline2\nnew line3\n");
    // Parent content
    mockAdoFetchText.mockResolvedValueOnce("line1\nline2\n");

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].addedLines).toContain("new line3");
    expect(result[0].addedLines).not.toContain("line1");
  });

  it("handles parent 404 for edits (treats as fully added)", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 12, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "ghi789", author: { name: "Dev", date: "2026-01-01" }, comment: "First commit" },
      ],
    });

    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Edit: 1 },
      changes: [{ item: { path: "/src/file.ts" }, changeType: "edit" }],
    });

    // New content succeeds
    mockAdoFetchText.mockResolvedValueOnce("all new content\nline two");
    // Parent 404
    mockAdoFetchText.mockRejectedValueOnce(new AdoApiError("Not Found", 404, "url"));

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].addedLines).toEqual(["all new content", "line two"]);
  });

  it("gracefully handles current-revision 404 by returning empty addedLines", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 17, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "cur404", author: { name: "Dev", date: "2026-01-01" }, comment: "Bad commit" },
      ],
    });

    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Add: 1 },
      changes: [{ item: { path: "/src/missing.ts" }, changeType: "add" }],
    });

    // Current-revision fetch returns 404 — should be handled gracefully
    mockAdoFetchText.mockRejectedValueOnce(new AdoApiError("Not Found", 404, "url"));

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].addedLines).toEqual([]);
  });

  it("handles parent 400 for edits (treats as fully added)", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 18, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "parent400", author: { name: "Dev", date: "2026-01-01" }, comment: "Squash commit" },
      ],
    });

    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Edit: 1 },
      changes: [{ item: { path: "/src/file.ts" }, changeType: "edit" }],
    });

    // New content succeeds
    mockAdoFetchText.mockResolvedValueOnce("content line 1\nline 2");
    // Parent 400 (unsupported tilde ref)
    mockAdoFetchText.mockRejectedValueOnce(new AdoApiError("Bad Request", 400, "url"));

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].addedLines).toEqual(["content line 1", "line 2"]);
  });

  it("skips PR when commit list fetch fails", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 19, repository: { id: "r1", name: "repo-a" } }),
    ];

    // PR commit list fetch fails
    mockAdoFetch.mockRejectedValueOnce(new AdoApiError("Bad Request", 400, "url"));

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toEqual([]);
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      "Skipping PR due to API error",
      expect.objectContaining({ prId: 19, repo: "repo-a" }),
    );
  });

  it("skips commit when changes fetch fails", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 20, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "bad-changes", author: { name: "Dev", date: "2026-01-01" }, comment: "Some commit" },
      ],
    });

    // Changes fetch fails
    mockAdoFetch.mockRejectedValueOnce(new AdoApiError("Bad Request", 400, "url"));

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toEqual([]);
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      "Skipping commit due to API error",
      expect.objectContaining({ commitId: "bad-changes", repo: "repo-a" }),
    );
  });

  it("skips delete changes", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 13, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "jkl012", author: { name: "Dev", date: "2026-01-01" }, comment: "Delete file" },
      ],
    });

    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Delete: 1 },
      changes: [{ item: { path: "/src/old.ts" }, changeType: "delete" }],
    });

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].addedLines).toEqual([]);
    expect(mockAdoFetchText).not.toHaveBeenCalled();
  });

  it("skips binary/non-code files", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 14, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "mno345", author: { name: "Dev", date: "2026-01-01" }, comment: "Add image" },
      ],
    });

    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Add: 1 },
      changes: [{ item: { path: "/assets/logo.png" }, changeType: "add" }],
    });

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].addedLines).toEqual([]);
    expect(mockAdoFetchText).not.toHaveBeenCalled();
  });

  it("skips merge commits", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 15, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 2,
      value: [
        { commitId: "aaa", author: { name: "Dev", date: "2026-01-01" }, comment: "Merge branch 'main'" },
        { commitId: "bbb", author: { name: "Dev", date: "2026-01-01" }, comment: "Real change" },
      ],
    });

    // Only the non-merge commit fetches changes
    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: {},
      changes: [],
    });

    const result = await fetchCommitDiffs(config, prs);
    expect(result).toHaveLength(1);
    expect(result[0].commitId).toBe("bbb");
    // adoFetch: 1 for commits, 1 for changes of "bbb" only
    expect(mockAdoFetch).toHaveBeenCalledTimes(2);
  });

  it("returns correct CommitWithDiff shape", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 1 } });

    const prs = [
      makePR({ pullRequestId: 16, repository: { id: "r1", name: "repo-a" } }),
    ];

    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "shape1", author: { name: "Author1", date: "2026-03-15" }, comment: "Shape test" },
      ],
    });

    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Add: 1 },
      changes: [{ item: { path: "/file.ts" }, changeType: "add" }],
    });

    mockAdoFetchText.mockResolvedValueOnce("line1");

    const result = await fetchCommitDiffs(config, prs);
    expect(result[0]).toEqual({
      commitId: "shape1",
      repoName: "repo-a",
      author: "Author1",
      date: "2026-03-15",
      message: "Shape test",
      addedLines: ["line1"],
    });
  });

  it("full pipeline: 2 repos, mixed changes, threshold filtering", async () => {
    mockReadSettings.mockResolvedValue({ aiSmells: { activeRepoThreshold: 2 } });

    // repo-a: 2 PRs (passes threshold), repo-b: 1 PR (filtered out)
    const prs = [
      makePR({ pullRequestId: 20, repository: { id: "r1", name: "repo-a" } }),
      makePR({ pullRequestId: 21, repository: { id: "r1", name: "repo-a" } }),
      makePR({ pullRequestId: 22, repository: { id: "r2", name: "repo-b" } }),
    ];

    // PR 20 commits
    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "c1", author: { name: "A", date: "2026-01-01" }, comment: "Add stuff" },
      ],
    });

    // PR 21 commits
    mockAdoFetch.mockResolvedValueOnce({
      count: 1,
      value: [
        { commitId: "c2", author: { name: "B", date: "2026-01-02" }, comment: "Edit stuff" },
      ],
    });

    // c1 changes: one add, one delete
    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Add: 1, Delete: 1 },
      changes: [
        { item: { path: "/new.ts" }, changeType: "add" },
        { item: { path: "/old.ts" }, changeType: "delete" },
      ],
    });

    // c2 changes: one edit
    mockAdoFetch.mockResolvedValueOnce({
      changeCounts: { Edit: 1 },
      changes: [
        { item: { path: "/existing.ts" }, changeType: "edit" },
      ],
    });

    // c1 new.ts content
    mockAdoFetchText.mockResolvedValueOnce("new file line");

    // c2 existing.ts new content
    mockAdoFetchText.mockResolvedValueOnce("old line\nadded line\n");
    // c2 existing.ts parent content
    mockAdoFetchText.mockResolvedValueOnce("old line\n");

    const result = await fetchCommitDiffs(config, prs);

    // 2 commits total (repo-b filtered out)
    expect(result).toHaveLength(2);
    expect(result[0].repoName).toBe("repo-a");
    expect(result[1].repoName).toBe("repo-a");

    // c1: add gives full content
    expect(result[0].addedLines).toEqual(["new file line"]);

    // c2: edit gives only the added diff line
    expect(result[1].addedLines).toContain("added line");
    expect(result[1].addedLines).not.toContain("old line");
  });
});
