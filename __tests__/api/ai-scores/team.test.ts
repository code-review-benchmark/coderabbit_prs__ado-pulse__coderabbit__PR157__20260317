import { GET } from "@/app/api/ai-scores/team/route";
import { NextRequest } from "next/server";
import type { OrchestrateResult, ScoredCommit } from "@/lib/ai/orchestrate";

jest.mock("@/lib/logger", () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), flush: jest.fn() },
}));

jest.mock("next/server", () => {
  const actual = jest.requireActual("next/server");
  return {
    ...actual,
    after: jest.fn((fn: () => void) => fn()),
  };
});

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

jest.mock("@/lib/aiSnapshots", () => ({
  persistAiSnapshot: jest.fn(),
}));

jest.mock("@/lib/ai/scorer", () => ({
  classify: jest.fn((score: number) => {
    if (score < 0.30) return "Human";
    if (score < 0.50) return "Mixed";
    if (score < 0.70) return "AI-Assisted";
    return "AI-Generated";
  }),
}));

function makeRequest(params: Record<string, string> = {}) {
  const url = new URL("http://localhost:3000/api/ai-scores/team");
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
      codeSignals: [],
      commitSignals: [],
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

describe("GET /api/ai-scores/team", () => {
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

  it("returns correct aggregated data shape", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([
        makeScoredCommit({ score: { combined: 0.75, codeScore: 0.6, commitScore: 0.9, classification: "AI-Generated", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c2", repoName: "repo-b", score: { combined: 0.1, codeScore: 0.05, commitScore: 0.15, classification: "Human", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c3", repoName: "repo-a", score: { combined: 0.55, codeScore: 0.4, commitScore: 0.7, classification: "AI-Assisted", codeSignals: [], commitSignals: [] } }),
      ]),
    );

    const res = await GET(makeRequest({ team: "TeamA", range: "14" }));
    const body = await res.json();

    expect(body.period).toBeDefined();
    expect(body.team.name).toBe("TeamA");
    expect(body.totalCommitsAnalyzed).toBe(3);
    expect(body.distribution.human).toBe(1);
    expect(body.distribution.aiGenerated).toBe(1);
    expect(body.distribution.aiAssisted).toBe(1);
    // aiAdoptionPct = (1 + 1) / 3 * 100 = 66.67
    expect(body.aiAdoptionPct).toBeCloseTo(66.67, 1);
    expect(Array.isArray(body.topRepos)).toBe(true);
    expect(Array.isArray(body.lowestRepos)).toBe(true);
  });

  it("handles zero commits gracefully", async () => {
    mockOrchestrate.mockResolvedValue(makeOrchestrateResult([]));

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.totalCommitsAnalyzed).toBe(0);
    expect(body.aiAdoptionPct).toBe(0);
    expect(body.distribution).toEqual({ human: 0, mixed: 0, aiAssisted: 0, aiGenerated: 0 });
    expect(body.topRepos).toEqual([]);
  });

  it("sorts topRepos desc and lowestRepos asc by aiPct", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([
        makeScoredCommit({ repoName: "low-repo", score: { combined: 0.1, codeScore: 0.05, commitScore: 0.15, classification: "Human", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c2", repoName: "high-repo", score: { combined: 0.8, codeScore: 0.7, commitScore: 0.9, classification: "AI-Generated", codeSignals: [], commitSignals: [] } }),
      ]),
    );

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.topRepos[0].repoName).toBe("high-repo");
    expect(body.lowestRepos[0].repoName).toBe("low-repo");
  });
});
