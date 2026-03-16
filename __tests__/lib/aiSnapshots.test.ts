jest.mock("fs", () => ({
  ...jest.requireActual("fs"),
  mkdirSync: jest.fn(),
}));

jest.mock("better-sqlite3", () => {
  const Actual = jest.requireActual("better-sqlite3");
  return function () {
    return new Actual(":memory:");
  };
});

import { closeDb } from "@/lib/db";
import {
  saveTeamAiSnapshot,
  saveMemberAiSnapshot,
  hasTeamAiSnapshotToday,
  hasMemberAiSnapshotToday,
  getTeamAiSnapshots,
  getMemberAiSnapshots,
  getTeamAiSnapshotRange,
  persistAiSnapshot,
} from "@/lib/aiSnapshots";

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-02-25T12:00:00Z"));
});

afterAll(() => {
  jest.useRealTimers();
});

afterEach(() => {
  closeDb();
});

// ── Team AI snapshots ────────────────────────────────────────────────

describe("team AI snapshots", () => {
  const teamParams = {
    teamId: "team-alpha",
    teamName: "Alpha",
    totalCommits: 20,
    aiPct: 0.45,
    aiGeneratedCount: 3,
    aiAssistedCount: 4,
    mixedCount: 2,
    humanCount: 11,
  };

  it("saveTeamAiSnapshot inserts a row", () => {
    saveTeamAiSnapshot(teamParams);

    const rows = getTeamAiSnapshots("team-alpha", 30);
    expect(rows).toHaveLength(1);
    expect(rows[0].teamId).toBe("team-alpha");
    expect(rows[0].teamName).toBe("Alpha");
    expect(rows[0].snapshotDate).toBe("2026-02-25");
    expect(rows[0].totalCommits).toBe(20);
    expect(rows[0].aiPct).toBe(0.45);
    expect(rows[0].aiGeneratedCount).toBe(3);
    expect(rows[0].aiAssistedCount).toBe(4);
    expect(rows[0].mixedCount).toBe(2);
    expect(rows[0].humanCount).toBe(11);
    expect(rows[0].captureSource).toBe("on-fetch");
  });

  it("duplicate insert for same team_id/date is ignored", () => {
    saveTeamAiSnapshot(teamParams);
    saveTeamAiSnapshot({ ...teamParams, totalCommits: 99 });

    const rows = getTeamAiSnapshots("team-alpha", 30);
    expect(rows).toHaveLength(1);
    expect(rows[0].totalCommits).toBe(20);
  });

  it("different team creates a separate row", () => {
    saveTeamAiSnapshot(teamParams);
    saveTeamAiSnapshot({ ...teamParams, teamId: "team-beta", teamName: "Beta" });

    const alphaRows = getTeamAiSnapshots("team-alpha", 30);
    const betaRows = getTeamAiSnapshots("team-beta", 30);
    expect(alphaRows).toHaveLength(1);
    expect(betaRows).toHaveLength(1);
  });

  it("stores explicit source value", () => {
    saveTeamAiSnapshot({ ...teamParams, source: "scheduled" });

    const rows = getTeamAiSnapshots("team-alpha", 30);
    expect(rows[0].captureSource).toBe("scheduled");
  });
});

// ── Member AI snapshots ──────────────────────────────────────────────

describe("member AI snapshots", () => {
  const memberParams = {
    teamId: "team-alpha",
    memberId: "alice@example.com",
    memberName: "Alice",
    totalCommits: 8,
    avgAiScore: 0.62,
    classification: "AI-Assisted" as const,
    topSignal: "formalDocumentation",
  };

  it("saveMemberAiSnapshot inserts a row", () => {
    saveMemberAiSnapshot(memberParams);

    const rows = getMemberAiSnapshots("team-alpha", 30);
    expect(rows).toHaveLength(1);
    expect(rows[0].memberId).toBe("alice@example.com");
    expect(rows[0].memberName).toBe("Alice");
    expect(rows[0].totalCommits).toBe(8);
    expect(rows[0].avgAiScore).toBe(0.62);
    expect(rows[0].classification).toBe("AI-Assisted");
    expect(rows[0].topSignal).toBe("formalDocumentation");
  });

  it("duplicate insert for same team/member/date is ignored", () => {
    saveMemberAiSnapshot(memberParams);
    saveMemberAiSnapshot({ ...memberParams, totalCommits: 99 });

    const rows = getMemberAiSnapshots("team-alpha", 30);
    expect(rows).toHaveLength(1);
    expect(rows[0].totalCommits).toBe(8);
  });

  it("different member creates a separate row", () => {
    saveMemberAiSnapshot(memberParams);
    saveMemberAiSnapshot({
      ...memberParams,
      memberId: "bob@example.com",
      memberName: "Bob",
    });

    const rows = getMemberAiSnapshots("team-alpha", 30);
    expect(rows).toHaveLength(2);
  });

  it("stores null top_signal", () => {
    saveMemberAiSnapshot({ ...memberParams, topSignal: null });

    const rows = getMemberAiSnapshots("team-alpha", 30);
    expect(rows[0].topSignal).toBeNull();
  });
});

// ── Dedup guards ─────────────────────────────────────────────────────

describe("hasTeamAiSnapshotToday", () => {
  it("returns false when no snapshot exists", () => {
    expect(hasTeamAiSnapshotToday("team-alpha")).toBe(false);
  });

  it("returns true after snapshot is saved", () => {
    saveTeamAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 10,
      aiPct: 0.3,
      aiGeneratedCount: 1,
      aiAssistedCount: 2,
      mixedCount: 1,
      humanCount: 6,
    });
    expect(hasTeamAiSnapshotToday("team-alpha")).toBe(true);
  });

  it("returns false for a different team", () => {
    saveTeamAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 10,
      aiPct: 0.3,
      aiGeneratedCount: 1,
      aiAssistedCount: 2,
      mixedCount: 1,
      humanCount: 6,
    });
    expect(hasTeamAiSnapshotToday("team-beta")).toBe(false);
  });
});

describe("hasMemberAiSnapshotToday", () => {
  it("returns false when no snapshot exists", () => {
    expect(hasMemberAiSnapshotToday("team-alpha", "alice")).toBe(false);
  });

  it("returns true after snapshot is saved", () => {
    saveMemberAiSnapshot({
      teamId: "team-alpha",
      memberId: "alice",
      memberName: "Alice",
      totalCommits: 5,
      avgAiScore: 0.5,
      classification: "Mixed",
      topSignal: null,
    });
    expect(hasMemberAiSnapshotToday("team-alpha", "alice")).toBe(true);
  });

  it("returns false for a different member", () => {
    saveMemberAiSnapshot({
      teamId: "team-alpha",
      memberId: "alice",
      memberName: "Alice",
      totalCommits: 5,
      avgAiScore: 0.5,
      classification: "Mixed",
      topSignal: null,
    });
    expect(hasMemberAiSnapshotToday("team-alpha", "bob")).toBe(false);
  });
});

// ── Read helpers ─────────────────────────────────────────────────────

describe("getTeamAiSnapshots", () => {
  it("returns empty array when no rows match", () => {
    const rows = getTeamAiSnapshots("nonexistent", 30);
    expect(rows).toEqual([]);
  });

  it("filters by team_id", () => {
    saveTeamAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 10,
      aiPct: 0.3,
      aiGeneratedCount: 1,
      aiAssistedCount: 2,
      mixedCount: 1,
      humanCount: 6,
    });
    saveTeamAiSnapshot({
      teamId: "team-beta",
      teamName: "Beta",
      totalCommits: 5,
      aiPct: 0.2,
      aiGeneratedCount: 0,
      aiAssistedCount: 1,
      mixedCount: 1,
      humanCount: 3,
    });

    const rows = getTeamAiSnapshots("team-alpha", 30);
    expect(rows).toHaveLength(1);
    expect(rows[0].teamId).toBe("team-alpha");
  });
});

describe("getMemberAiSnapshots", () => {
  it("returns empty array when no rows match", () => {
    const rows = getMemberAiSnapshots("nonexistent", 30);
    expect(rows).toEqual([]);
  });

  it("returns all members for a team", () => {
    saveMemberAiSnapshot({
      teamId: "team-alpha",
      memberId: "alice",
      memberName: "Alice",
      totalCommits: 5,
      avgAiScore: 0.5,
      classification: "Mixed",
      topSignal: null,
    });
    saveMemberAiSnapshot({
      teamId: "team-alpha",
      memberId: "bob",
      memberName: "Bob",
      totalCommits: 8,
      avgAiScore: 0.7,
      classification: "AI-Generated",
      topSignal: "templatePatterns",
    });

    const rows = getMemberAiSnapshots("team-alpha", 30);
    expect(rows).toHaveLength(2);
  });
});

describe("getTeamAiSnapshotRange", () => {
  it("returns most recent snapshot in range", () => {
    saveTeamAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 10,
      aiPct: 0.3,
      aiGeneratedCount: 1,
      aiAssistedCount: 2,
      mixedCount: 1,
      humanCount: 6,
    });

    const result = getTeamAiSnapshotRange("team-alpha", 7);
    expect(result).not.toBeNull();
    expect(result!.teamId).toBe("team-alpha");
    expect(result!.snapshotDate).toBe("2026-02-25");
  });

  it("returns null when no snapshots exist", () => {
    expect(getTeamAiSnapshotRange("team-alpha", 7)).toBeNull();
  });

  it("returns null for wrong team", () => {
    saveTeamAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 10,
      aiPct: 0.3,
      aiGeneratedCount: 1,
      aiAssistedCount: 2,
      mixedCount: 1,
      humanCount: 6,
    });
    expect(getTeamAiSnapshotRange("team-beta", 7)).toBeNull();
  });
});

// ── persistAiSnapshot (bulk on-fetch) ────────────────────────────────

describe("persistAiSnapshot", () => {
  it("saves team and member snapshots in one call", () => {
    persistAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 15,
      aiPct: 0.4,
      aiGeneratedCount: 2,
      aiAssistedCount: 3,
      mixedCount: 2,
      humanCount: 8,
      members: [
        {
          memberId: "alice",
          memberName: "Alice",
          totalCommits: 8,
          avgAiScore: 0.6,
          classification: "AI-Assisted",
          topSignal: "formalDocumentation",
        },
        {
          memberId: "bob",
          memberName: "Bob",
          totalCommits: 7,
          avgAiScore: 0.2,
          classification: "Human",
          topSignal: null,
        },
      ],
    });

    const teamRows = getTeamAiSnapshots("team-alpha", 30);
    expect(teamRows).toHaveLength(1);
    expect(teamRows[0].totalCommits).toBe(15);

    const memberRows = getMemberAiSnapshots("team-alpha", 30);
    expect(memberRows).toHaveLength(2);
  });

  it("skips if team snapshot already exists today", () => {
    saveTeamAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 10,
      aiPct: 0.3,
      aiGeneratedCount: 1,
      aiAssistedCount: 2,
      mixedCount: 1,
      humanCount: 6,
    });

    // Should be a no-op — no members saved either
    persistAiSnapshot({
      teamId: "team-alpha",
      teamName: "Alpha",
      totalCommits: 99,
      aiPct: 0.9,
      aiGeneratedCount: 50,
      aiAssistedCount: 30,
      mixedCount: 10,
      humanCount: 9,
      members: [
        {
          memberId: "alice",
          memberName: "Alice",
          totalCommits: 99,
          avgAiScore: 0.9,
          classification: "AI-Generated",
          topSignal: "largeCodeDumps",
        },
      ],
    });

    const teamRows = getTeamAiSnapshots("team-alpha", 30);
    expect(teamRows).toHaveLength(1);
    expect(teamRows[0].totalCommits).toBe(10);

    const memberRows = getMemberAiSnapshots("team-alpha", 30);
    expect(memberRows).toHaveLength(0);
  });

  it("uses specified source", () => {
    persistAiSnapshot(
      {
        teamId: "team-alpha",
        teamName: "Alpha",
        totalCommits: 10,
        aiPct: 0.3,
        aiGeneratedCount: 1,
        aiAssistedCount: 2,
        mixedCount: 1,
        humanCount: 6,
        members: [],
      },
      "scheduled"
    );

    const rows = getTeamAiSnapshots("team-alpha", 30);
    expect(rows[0].captureSource).toBe("scheduled");
  });
});
