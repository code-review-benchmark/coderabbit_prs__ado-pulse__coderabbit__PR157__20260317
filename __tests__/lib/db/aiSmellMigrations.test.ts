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

import { getDb, closeDb } from "@/lib/db";

afterEach(() => {
  closeDb();
});

describe("AI smell migrations", () => {
  it("creates team_ai_snapshots table with correct columns", () => {
    const db = getDb();
    const cols = db
      .prepare("SELECT name FROM pragma_table_info('team_ai_snapshots')")
      .all() as Array<{ name: string }>;
    const colNames = cols.map((c) => c.name);

    expect(colNames).toContain("id");
    expect(colNames).toContain("team_id");
    expect(colNames).toContain("team_name");
    expect(colNames).toContain("snapshot_date");
    expect(colNames).toContain("captured_at");
    expect(colNames).toContain("capture_source");
    expect(colNames).toContain("total_commits");
    expect(colNames).toContain("ai_pct");
    expect(colNames).toContain("ai_generated_count");
    expect(colNames).toContain("ai_assisted_count");
    expect(colNames).toContain("mixed_count");
    expect(colNames).toContain("human_count");
  });

  it("creates member_ai_snapshots table with correct columns", () => {
    const db = getDb();
    const cols = db
      .prepare("SELECT name FROM pragma_table_info('member_ai_snapshots')")
      .all() as Array<{ name: string }>;
    const colNames = cols.map((c) => c.name);

    expect(colNames).toContain("id");
    expect(colNames).toContain("team_id");
    expect(colNames).toContain("member_id");
    expect(colNames).toContain("member_name");
    expect(colNames).toContain("snapshot_date");
    expect(colNames).toContain("total_commits");
    expect(colNames).toContain("avg_ai_score");
    expect(colNames).toContain("classification");
    expect(colNames).toContain("top_signal");
  });

  it("enforces UNIQUE(team_id, snapshot_date) on team_ai_snapshots", () => {
    const db = getDb();
    db.prepare(
      `INSERT INTO team_ai_snapshots (team_id, team_name, snapshot_date, total_commits, ai_pct,
         ai_generated_count, ai_assisted_count, mixed_count, human_count)
       VALUES ('t1', 'Team 1', '2026-02-25', 10, 0.5, 3, 2, 3, 2)`
    ).run();

    // Duplicate should fail
    expect(() => {
      db.prepare(
        `INSERT INTO team_ai_snapshots (team_id, team_name, snapshot_date, total_commits, ai_pct,
           ai_generated_count, ai_assisted_count, mixed_count, human_count)
         VALUES ('t1', 'Team 1', '2026-02-25', 20, 0.6, 4, 3, 2, 1)`
      ).run();
    }).toThrow();
  });

  it("enforces UNIQUE(team_id, member_id, snapshot_date) on member_ai_snapshots", () => {
    const db = getDb();
    db.prepare(
      `INSERT INTO member_ai_snapshots (team_id, member_id, member_name, snapshot_date,
         total_commits, avg_ai_score, classification)
       VALUES ('t1', 'm1', 'Alice', '2026-02-25', 5, 0.6, 'AI-Assisted')`
    ).run();

    expect(() => {
      db.prepare(
        `INSERT INTO member_ai_snapshots (team_id, member_id, member_name, snapshot_date,
           total_commits, avg_ai_score, classification)
         VALUES ('t1', 'm1', 'Alice', '2026-02-25', 8, 0.7, 'AI-Generated')`
      ).run();
    }).toThrow();
  });

  it("allows different dates for same team", () => {
    const db = getDb();
    db.prepare(
      `INSERT INTO team_ai_snapshots (team_id, team_name, snapshot_date, total_commits, ai_pct,
         ai_generated_count, ai_assisted_count, mixed_count, human_count)
       VALUES ('t1', 'Team 1', '2026-02-25', 10, 0.5, 3, 2, 3, 2)`
    ).run();
    db.prepare(
      `INSERT INTO team_ai_snapshots (team_id, team_name, snapshot_date, total_commits, ai_pct,
         ai_generated_count, ai_assisted_count, mixed_count, human_count)
       VALUES ('t1', 'Team 1', '2026-02-26', 12, 0.6, 4, 3, 3, 2)`
    ).run();

    const rows = db.prepare("SELECT * FROM team_ai_snapshots").all();
    expect(rows).toHaveLength(2);
  });

  it("migration is idempotent (reapplying on same DB is safe)", () => {
    const db = getDb();
    const countBefore = (
      db
        .prepare("SELECT COUNT(*) as c FROM pragma_table_info('team_ai_snapshots')")
        .get() as { c: number }
    ).c;

    // Re-run the migration on the same connection — should not throw
    const { applyAiSmellMigrations } = require("@/lib/db/aiSmellMigrations");
    applyAiSmellMigrations(db);

    const countAfter = (
      db
        .prepare("SELECT COUNT(*) as c FROM pragma_table_info('team_ai_snapshots')")
        .get() as { c: number }
    ).c;

    expect(countBefore).toBe(countAfter);
    expect(countBefore).toBeGreaterThan(0);
  });
});
