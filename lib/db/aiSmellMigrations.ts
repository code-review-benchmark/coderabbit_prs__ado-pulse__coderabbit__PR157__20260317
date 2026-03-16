import type Database from "better-sqlite3";

/**
 * Create AI snapshot tables following the existing snapshot pattern.
 * Called from `lib/db.ts` during app startup.
 */
export function applyAiSmellMigrations(conn: Database.Database): void {
  conn.transaction(() => {
    conn.exec(`
      CREATE TABLE IF NOT EXISTS team_ai_snapshots (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id          TEXT    NOT NULL,
        team_name        TEXT    NOT NULL,
        snapshot_date    TEXT    NOT NULL,
        captured_at      TEXT    NOT NULL DEFAULT (datetime('now')),
        capture_source   TEXT    NOT NULL DEFAULT 'on-fetch',
        total_commits    INTEGER NOT NULL DEFAULT 0,
        ai_pct           REAL    NOT NULL DEFAULT 0,
        ai_generated_count INTEGER NOT NULL DEFAULT 0,
        ai_assisted_count  INTEGER NOT NULL DEFAULT 0,
        mixed_count      INTEGER NOT NULL DEFAULT 0,
        human_count      INTEGER NOT NULL DEFAULT 0,
        UNIQUE(team_id, snapshot_date)
      )
    `);

    conn.exec(`
      CREATE INDEX IF NOT EXISTS idx_team_ai_snapshots_team_date
        ON team_ai_snapshots(team_id, snapshot_date)
    `);

    conn.exec(`
      CREATE TABLE IF NOT EXISTS member_ai_snapshots (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id          TEXT    NOT NULL,
        member_id        TEXT    NOT NULL,
        member_name      TEXT    NOT NULL,
        snapshot_date    TEXT    NOT NULL,
        total_commits    INTEGER NOT NULL DEFAULT 0,
        avg_ai_score     REAL    NOT NULL DEFAULT 0,
        classification   TEXT    NOT NULL DEFAULT 'Human',
        top_signal       TEXT,
        UNIQUE(team_id, member_id, snapshot_date)
      )
    `);

    conn.exec(`
      CREATE INDEX IF NOT EXISTS idx_member_ai_snapshots_team_date
        ON member_ai_snapshots(team_id, snapshot_date)
    `);
  })();
}
