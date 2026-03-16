import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { applyAiSmellMigrations } from "@/lib/db/aiSmellMigrations";

let db: Database.Database | null = null;

/**
 * Return the module-level SQLite singleton, creating it on first call.
 * DB file lives at `data/ado-pulse.db` relative to cwd (Docker bind-mount friendly).
 */
export function getDb(): Database.Database {
  if (db) return db;

  const dbPath = path.join(process.cwd(), "data", "ado-pulse.db");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new Database(dbPath);

  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  initSchema(db);
  applyMigrations(db);
  applyAiSmellMigrations(db);
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

function initSchema(conn: Database.Database): void {
  conn.transaction(() => {
    conn.exec(`
      CREATE TABLE IF NOT EXISTS team_pr_snapshots (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        snapshot_date TEXT    NOT NULL,
        team_slug     TEXT    NOT NULL,
        org           TEXT    NOT NULL,
        project       TEXT    NOT NULL,
        metrics_json  TEXT    NOT NULL,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
        UNIQUE(snapshot_date, team_slug, org, project)
      )
    `);

    conn.exec(`
      CREATE TABLE IF NOT EXISTS time_tracking_snapshots (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        snapshot_date TEXT    NOT NULL,
        member_id     TEXT    NOT NULL,
        member_name   TEXT    NOT NULL,
        org           TEXT    NOT NULL,
        hours_json    TEXT    NOT NULL,
        total_hours   REAL    NOT NULL DEFAULT 0,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
        UNIQUE(snapshot_date, member_id, org)
      )
    `);

    conn.exec(`
      CREATE INDEX IF NOT EXISTS idx_team_pr_snapshots_org_project_date
        ON team_pr_snapshots(org, project, snapshot_date)
    `);

    conn.exec(`
      CREATE INDEX IF NOT EXISTS idx_time_tracking_snapshots_org_date
        ON time_tracking_snapshots(org, snapshot_date)
    `);

    conn.exec(`
      CREATE TABLE IF NOT EXISTS scheduler_log (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        snapshot_date TEXT    NOT NULL,
        job_type      TEXT    NOT NULL,
        status        TEXT    NOT NULL,
        teams_saved   INTEGER,
        error_msg     TEXT,
        duration_ms   INTEGER,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
      )
    `);
  })();
}

function applyMigrations(conn: Database.Database): void {
  // Add source column to team_pr_snapshots
  try {
    conn.exec(
      `ALTER TABLE team_pr_snapshots ADD COLUMN source TEXT NOT NULL DEFAULT 'on-fetch'`
    );
  } catch (e: unknown) {
    if (!(e instanceof Error && e.message.includes("duplicate column"))) throw e;
  }

  // Add source column to time_tracking_snapshots
  try {
    conn.exec(
      `ALTER TABLE time_tracking_snapshots ADD COLUMN source TEXT NOT NULL DEFAULT 'on-fetch'`
    );
  } catch (e: unknown) {
    if (!(e instanceof Error && e.message.includes("duplicate column"))) throw e;
  }

  // Migrate scheduler_log from old schema (run_date/run_type/detail) to new
  const cols = conn
    .prepare(`SELECT name FROM pragma_table_info('scheduler_log')`)
    .all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));

  if (colNames.has("run_date") && !colNames.has("snapshot_date")) {
    conn.exec(`DROP TABLE scheduler_log`);
    conn.exec(`
      CREATE TABLE scheduler_log (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        snapshot_date TEXT    NOT NULL,
        job_type      TEXT    NOT NULL,
        status        TEXT    NOT NULL,
        teams_saved   INTEGER,
        error_msg     TEXT,
        duration_ms   INTEGER,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
      )
    `);
  }
}
