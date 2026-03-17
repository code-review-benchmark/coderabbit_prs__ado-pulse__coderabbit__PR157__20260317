import { GET } from "@/app/api/ai-scores/commits/route";
import { NextRequest } from "next/server";
import type { OrchestrateResult, ScoredCommit } from "@/lib/ai/orchestrate";

jest.mock("@/lib/logger", () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), flush: jest.fn() },
}));

jest.mock("@/lib/ado/helpers", () => ({
  extractConfig: jest.fn().mockResolvedValue({
    org: "test-org",
    project: "test-project",
    pat: "test-pat",
  }),
  jsonWithCache: jest.fn((data: unknown) => {
    const { NextResponse } = require("next/server");
    return NextResponse.json(data);
  }),
  handleApiError: jest.fn((error: unknown) => {
    const { NextResponse } = require("next/server");
    const message = error instanceof Error ? error.message : "An unexpected error occurred";
    return NextResponse.json({ error: message }, { status: 500 });
  }),
}));

const mockOrchestrate = jest.fn();
jest.mock("@/lib/ai/orchestrate", () => ({
  orchestrateAiScoring: (...args: unknown[]) => mockOrchestrate(...args),
}));

function makeRequest(params: Record<string, string> = {}) {
  const url = new URL("http://localhost:3000/api/ai-scores/commits");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new NextRequest(url, {
    headers: { "x-ado-org": "o", "x-ado-project": "p", "x-ado-pat": "t" },
  });
}

function makeScoredCommit(overrides: Partial<ScoredCommit> = {}): ScoredCommit {
  return {
    commitId: "c1",
    repoName: "repo-a",
    author: "Alice",
    authorId: "m1",
    date: "2024-01-01",
    message: "feat: add thing",
    score: {
      combined: 0.75,
      codeScore: 0.6,
      commitScore: 0.9,
      classification: "AI-Generated",
      codeSignals: [{ signal: "verboseNaming", fired: true, score: 0.5, weight: 0.12 }],
      commitSignals: [{ signal: "explicitAiMention", fired: true, score: 0.4, weight: 0.4 }],
    },
    ...overrides,
  };
}

function makeOrchestrateResult(commits: ScoredCommit[] = []): OrchestrateResult {
  return {
    teamName: "TeamA",
    teamId: "t1",
    scoredCommits: commits,
    totalCommitsAnalyzed: commits.length,
  };
}

describe("GET /api/ai-scores/commits", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when no auth config", async () => {
    const { extractConfig } = require("@/lib/ado/helpers");
    const { NextResponse } = require("next/server");
    extractConfig.mockResolvedValueOnce(
      NextResponse.json({ error: "Missing headers" }, { status: 401 }),
    );
    const res = await GET(makeRequest({ team: "TeamA" }));
    expect(res.status).toBe(401);
  });

  it("returns 400 when no team specified", async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/No team specified/);
  });

  it("returns non-human commits sorted by score desc", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([
        makeScoredCommit({ commitId: "c1", score: { combined: 0.5, codeScore: 0.4, commitScore: 0.6, classification: "AI-Assisted", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c2", score: { combined: 0.1, codeScore: 0.05, commitScore: 0.15, classification: "Human", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c3", score: { combined: 0.8, codeScore: 0.7, commitScore: 0.9, classification: "AI-Generated", codeSignals: [], commitSignals: [] } }),
      ]),
    );

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.commits).toHaveLength(2); // Human filtered out
    expect(body.commits[0].commitId).toBe("c3"); // highest score first
    expect(body.commits[1].commitId).toBe("c1");
    expect(body.commits[0].score).toBe(0.8);
  });

  it("includes fired signal names in response", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([makeScoredCommit()]),
    );

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.commits[0].signals).toContain("verboseNaming");
    expect(body.commits[0].signals).toContain("explicitAiMention");
  });

  it("includes commitUrl linking to ADO", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([makeScoredCommit({ commitId: "abc123", repoName: "my-repo" })]),
    );

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.commits[0].commitUrl).toBe(
      "https://dev.azure.com/test-org/test-project/_git/my-repo/commit/abc123"
    );
  });

  it("handles zero commits gracefully", async () => {
    mockOrchestrate.mockResolvedValue(makeOrchestrateResult([]));

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.commits).toEqual([]);
  });

  it("respects limit parameter", async () => {
    const commits = Array.from({ length: 10 }, (_, i) =>
      makeScoredCommit({
        commitId: `c${i}`,
        score: { combined: 0.9 - i * 0.05, codeScore: 0.5, commitScore: 0.5, classification: "AI-Generated", codeSignals: [], commitSignals: [] },
      }),
    );
    mockOrchestrate.mockResolvedValue(makeOrchestrateResult(commits));

    const res = await GET(makeRequest({ team: "TeamA", limit: "3" }));
    const body = await res.json();

    expect(body.commits).toHaveLength(3);
    expect(body.commits[0].commitId).toBe("c0");
  });

  it("clamps limit to max 200", async () => {
    const commits = [makeScoredCommit()];
    mockOrchestrate.mockResolvedValue(makeOrchestrateResult(commits));

    const res = await GET(makeRequest({ team: "TeamA", limit: "999" }));
    const body = await res.json();

    // Should not error, just cap at 200
    expect(body.commits).toBeDefined();
  });

  it("handles invalid limit gracefully", async () => {
    mockOrchestrate.mockResolvedValue(makeOrchestrateResult([makeScoredCommit()]));

    const res = await GET(makeRequest({ team: "TeamA", limit: "abc" }));
    const body = await res.json();

    // Falls back to default 50
    expect(body.commits).toBeDefined();
  });

  it("returns all commits for author including Human when author filter is set", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([
        makeScoredCommit({ commitId: "c1", author: "Alice", score: { combined: 0.8, codeScore: 0.7, commitScore: 0.9, classification: "AI-Generated", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c2", author: "Alice", score: { combined: 0.1, codeScore: 0.05, commitScore: 0.15, classification: "Human", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c3", author: "Bob", score: { combined: 0.9, codeScore: 0.8, commitScore: 1.0, classification: "AI-Generated", codeSignals: [], commitSignals: [] } }),
      ]),
    );

    const res = await GET(makeRequest({ team: "TeamA", author: "Alice" }));
    const body = await res.json();

    expect(body.commits).toHaveLength(2);
    expect(body.commits.every((c: { author: string }) => c.author === "Alice")).toBe(true);
    // Human commit should be included
    expect(body.commits[1].classification).toBe("Human");
  });

  it("author filter is case-insensitive", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([
        makeScoredCommit({ commitId: "c1", author: "Alice" }),
      ]),
    );

    const res = await GET(makeRequest({ team: "TeamA", author: "alice" }));
    const body = await res.json();

    expect(body.commits).toHaveLength(1);
  });
});
