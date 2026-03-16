import { GET } from "@/app/api/trends/ai-adoption/route";
import { NextRequest } from "next/server";
import * as aiSnapshots from "@/lib/aiSnapshots";

jest.mock("@/lib/aiSnapshots");

const mockedGetSnapshots = aiSnapshots.getTeamAiSnapshotsByName as jest.MockedFunction<typeof aiSnapshots.getTeamAiSnapshotsByName>;

function makeRequest(query: string): NextRequest {
  return new NextRequest(`http://localhost:3000/api/trends/ai-adoption?${query}`, {
    headers: {
      "x-ado-org": "org",
      "x-ado-project": "proj",
      "x-ado-pat": "pat",
    },
  });
}

describe("GET /api/trends/ai-adoption", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("returns 400 when team is missing", async () => {
    const res = await GET(makeRequest(""));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/team/i);
  });

  it("returns snapshot points for a team", async () => {
    mockedGetSnapshots.mockReturnValue([
      {
        id: 1,
        teamId: "t1",
        teamName: "MyTeam",
        snapshotDate: "2026-03-10",
        capturedAt: "2026-03-10T12:00:00Z",
        captureSource: "api",
        totalCommits: 42,
        aiPct: 35.5,
        aiGeneratedCount: 10,
        aiAssistedCount: 5,
        mixedCount: 8,
        humanCount: 19,
      },
    ]);

    const res = await GET(makeRequest("team=MyTeam&days=30"));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.points).toHaveLength(1);
    expect(body.points[0]).toEqual({
      date: "2026-03-10",
      aiPct: 35.5,
      totalCommits: 42,
      aiGenerated: 10,
      aiAssisted: 5,
      mixed: 8,
      human: 19,
    });
    expect(body.days).toBe(30);
  });

  it("defaults to 90 days and caps at 365", async () => {
    mockedGetSnapshots.mockReturnValue([]);

    await GET(makeRequest("team=MyTeam"));
    expect(mockedGetSnapshots).toHaveBeenCalledWith("MyTeam", 90);

    await GET(makeRequest("team=MyTeam&days=999"));
    expect(mockedGetSnapshots).toHaveBeenCalledWith("MyTeam", 365);
  });
});
