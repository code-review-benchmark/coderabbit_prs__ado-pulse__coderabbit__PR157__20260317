import { orchestrateAiScoring } from "@/lib/ai/orchestrate";
import type { AdoConfig, PullRequest, TeamMember, CommitWithDiff } from "@/lib/ado/types";
import type { AiScoreResult } from "@/lib/ai/types";

jest.mock("@/lib/logger", () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), flush: jest.fn() },
}));

const mockFindTeamByName = jest.fn();
const mockGetTeamMembers = jest.fn();
jest.mock("@/lib/ado/teams", () => ({
  findTeamByName: (...args: unknown[]) => mockFindTeamByName(...args),
  getTeamMembers: (...args: unknown[]) => mockGetTeamMembers(...args),
}));

const mockGetPullRequests = jest.fn();
jest.mock("@/lib/ado/pullRequests", () => ({
  getPullRequests: (...args: unknown[]) => mockGetPullRequests(...args),
}));

const mockFetchCommitDiffs = jest.fn();
jest.mock("@/lib/ai/fetchCommitDiffs", () => ({
  fetchCommitDiffs: (...args: unknown[]) => mockFetchCommitDiffs(...args),
}));

const mockScoreAiLikelihood = jest.fn();
jest.mock("@/lib/ai/scorer", () => ({
  scoreAiLikelihood: (...args: unknown[]) => mockScoreAiLikelihood(...args),
}));

const config: AdoConfig = { org: "org", project: "proj", pat: "pat" };

const members: TeamMember[] = [
  { id: "m1", displayName: "Alice", uniqueName: "alice@test.com" },
  { id: "m2", displayName: "Bob", uniqueName: "bob@test.com" },
];

function makePR(author: { id: string; displayName: string; uniqueName: string }, repoName = "repo-a"): PullRequest {
  return {
    pullRequestId: 1,
    title: "Test PR",
    createdBy: author,
    creationDate: "2024-01-01T00:00:00Z",
    closedDate: "2024-01-02T00:00:00Z",
    repository: { id: "r1", name: repoName },
    reviewers: [],
    workItemRefs: [],
  };
}

const defaultScore: AiScoreResult = {
  combined: 0.65,
  codeScore: 0.5,
  commitScore: 0.8,
  classification: "AI-Assisted",
  codeSignals: [],
  commitSignals: [],
};

describe("orchestrateAiScoring", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFindTeamByName.mockResolvedValue({ id: "t1", name: "TeamA" });
    mockGetTeamMembers.mockResolvedValue(members);
  });

  it("returns scored commits for team PRs", async () => {
    const prs = [
      makePR({ id: "m1", displayName: "Alice", uniqueName: "alice@test.com" }),
      makePR({ id: "outsider", displayName: "Charlie", uniqueName: "charlie@test.com" }),
    ];
    mockGetPullRequests.mockResolvedValue(prs);

    const commits: CommitWithDiff[] = [
      { commitId: "c1", repoName: "repo-a", author: "Alice", date: "2024-01-01", message: "feat: add thing", addedLines: ["const x = 1;"] },
    ];
    mockFetchCommitDiffs.mockResolvedValue(commits);
    mockScoreAiLikelihood.mockResolvedValue(defaultScore);

    const result = await orchestrateAiScoring(config, "TeamA", new Date("2024-01-01"));

    expect(result.teamName).toBe("TeamA");
    expect(result.teamId).toBe("t1");
    expect(result.scoredCommits).toHaveLength(1);
    expect(result.scoredCommits[0].authorId).toBe("m1");
    expect(result.scoredCommits[0].score.classification).toBe("AI-Assisted");

    // Outsider PR should be filtered out
    expect(mockFetchCommitDiffs).toHaveBeenCalledWith(
      config,
      expect.arrayContaining([expect.objectContaining({ pullRequestId: 1 })]),
    );
    const passedPRs = mockFetchCommitDiffs.mock.calls[0][1];
    expect(passedPRs).toHaveLength(1);
  });

  it("handles zero commits gracefully", async () => {
    mockGetPullRequests.mockResolvedValue([]);
    mockFetchCommitDiffs.mockResolvedValue([]);

    const result = await orchestrateAiScoring(config, "TeamA", new Date("2024-01-01"));

    expect(result.totalCommitsAnalyzed).toBe(0);
    expect(result.scoredCommits).toEqual([]);
  });

  it("filters PRs to team members using case-insensitive matching", async () => {
    const prs = [
      makePR({ id: "m1", displayName: "Alice", uniqueName: "ALICE@TEST.COM" }),
    ];
    mockGetPullRequests.mockResolvedValue(prs);
    mockFetchCommitDiffs.mockResolvedValue([]);

    await orchestrateAiScoring(config, "TeamA", new Date("2024-01-01"));

    const passedPRs = mockFetchCommitDiffs.mock.calls[0][1];
    expect(passedPRs).toHaveLength(1);
  });

  it("matches commit author to team member by displayName fallback", async () => {
    const prs = [
      makePR({ id: "m2", displayName: "Bob", uniqueName: "bob@test.com" }),
    ];
    mockGetPullRequests.mockResolvedValue(prs);

    const commits: CommitWithDiff[] = [
      { commitId: "c2", repoName: "repo-a", author: "Bob", date: "2024-01-01", message: "fix: thing", addedLines: [] },
    ];
    mockFetchCommitDiffs.mockResolvedValue(commits);
    mockScoreAiLikelihood.mockResolvedValue(defaultScore);

    const result = await orchestrateAiScoring(config, "TeamA", new Date("2024-01-01"));

    expect(result.scoredCommits[0].authorId).toBe("m2");
  });
});
