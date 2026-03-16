import { GET } from "@/app/api/ai-scores/members/route";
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
  const url = new URL("http://localhost:3000/api/ai-scores/members");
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

describe("GET /api/ai-scores/members", () => {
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

  it("returns correct per-member data", async () => {
    mockOrchestrate.mockResolvedValue(
      makeOrchestrateResult([
        makeScoredCommit({ author: "Alice", authorId: "m1", score: { combined: 0.8, codeScore: 0.7, commitScore: 0.9, classification: "AI-Generated", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c2", author: "Alice", authorId: "m1", score: { combined: 0.6, codeScore: 0.5, commitScore: 0.7, classification: "AI-Assisted", codeSignals: [], commitSignals: [] } }),
        makeScoredCommit({ commitId: "c3", author: "Bob", authorId: "m2", score: { combined: 0.1, codeScore: 0.05, commitScore: 0.15, classification: "Human", codeSignals: [], commitSignals: [] } }),
      ]),
    );

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.period).toBeDefined();
    expect(body.team.name).toBe("TeamA");
    expect(body.members).toHaveLength(2);

    // Sorted by aiScore desc: Alice (0.7 avg) before Bob (0.1 avg)
    expect(body.members[0].displayName).toBe("Alice");
    expect(body.members[0].commits).toBe(2);
    expect(body.members[0].aiScore).toBe(0.7);
    expect(body.members[0].classification).toBe("AI-Generated");

    expect(body.members[1].displayName).toBe("Bob");
    expect(body.members[1].commits).toBe(1);
    expect(body.members[1].aiScore).toBe(0.1);
    expect(body.members[1].classification).toBe("Human");
  });

  it("handles zero commits gracefully", async () => {
    mockOrchestrate.mockResolvedValue(makeOrchestrateResult([]));

    const res = await GET(makeRequest({ team: "TeamA" }));
    const body = await res.json();

    expect(body.members).toEqual([]);
  });
});
