import { getDb } from "@/lib/db";
import { today, dateDaysAgo } from "@/lib/dateUtils";
import { logger } from "@/lib/logger";
import type { AiClassification } from "@/lib/ai/types";

// ── Row types ────────────────────────────────────────────────────────

export interface TeamAiSnapshotRow {
  id: number;
  teamId: string;
  teamName: string;
  snapshotDate: string;
  capturedAt: string;
  captureSource: string;
  totalCommits: number;
  aiPct: number;
  aiGeneratedCount: number;
  aiAssistedCount: number;
  mixedCount: number;
  humanCount: number;
}

export interface MemberAiSnapshotRow {
  id: number;
  teamId: string;
  memberId: string;
  memberName: string;
  snapshotDate: string;
  totalCommits: number;
  avgAiScore: number;
  classification: AiClassification;
  topSignal: string | null;
}

// ── Save helpers ─────────────────────────────────────────────────────

export function saveTeamAiSnapshot(params: {
  teamId: string;
  teamName: string;
  totalCommits: number;
  aiPct: number;
  aiGeneratedCount: number;
  aiAssistedCount: number;
  mixedCount: number;
  humanCount: number;
  source?: "on-fetch" | "scheduled" | "backfill";
}): void {
  const db = getDb();
  db.prepare(
    `INSERT OR IGNORE INTO team_ai_snapshots
       (team_id, team_name, snapshot_date, capture_source,
        total_commits, ai_pct, ai_generated_count, ai_assisted_count, mixed_count, human_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.teamId,
    params.teamName,
    today(),
    params.source ?? "on-fetch",
    params.totalCommits,
    params.aiPct,
    params.aiGeneratedCount,
    params.aiAssistedCount,
    params.mixedCount,
    params.humanCount
  );
}

export function saveMemberAiSnapshot(params: {
  teamId: string;
  memberId: string;
  memberName: string;
  totalCommits: number;
  avgAiScore: number;
  classification: AiClassification;
  topSignal: string | null;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT OR IGNORE INTO member_ai_snapshots
       (team_id, member_id, member_name, snapshot_date,
        total_commits, avg_ai_score, classification, top_signal)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.teamId,
    params.memberId,
    params.memberName,
    today(),
    params.totalCommits,
    params.avgAiScore,
    params.classification,
    params.topSignal
  );
}

// ── Dedup guards ─────────────────────────────────────────────────────

export function hasTeamAiSnapshotToday(teamId: string): boolean {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT 1 FROM team_ai_snapshots
       WHERE team_id = ? AND snapshot_date = ?
       LIMIT 1`
    )
    .get(teamId, today());
  return row !== undefined;
}

export function hasMemberAiSnapshotToday(
  teamId: string,
  memberId: string
): boolean {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT 1 FROM member_ai_snapshots
       WHERE team_id = ? AND member_id = ? AND snapshot_date = ?
       LIMIT 1`
    )
    .get(teamId, memberId, today());
  return row !== undefined;
}

// ── Read helpers ─────────────────────────────────────────────────────

export function getTeamAiSnapshotsByName(
  teamName: string,
  days: number
): TeamAiSnapshotRow[] {
  const db = getDb();
  const cutoff = dateDaysAgo(days);

  const rows = db
    .prepare(
      `SELECT id, team_id, team_name, snapshot_date, captured_at, capture_source,
              total_commits, ai_pct, ai_generated_count, ai_assisted_count, mixed_count, human_count
       FROM team_ai_snapshots
       WHERE team_name = ? AND snapshot_date >= ?
       ORDER BY snapshot_date ASC
       LIMIT 365`
    )
    .all(teamName, cutoff) as Array<{
    id: number;
    team_id: string;
    team_name: string;
    snapshot_date: string;
    captured_at: string;
    capture_source: string;
    total_commits: number;
    ai_pct: number;
    ai_generated_count: number;
    ai_assisted_count: number;
    mixed_count: number;
    human_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    teamId: r.team_id,
    teamName: r.team_name,
    snapshotDate: r.snapshot_date,
    capturedAt: r.captured_at,
    captureSource: r.capture_source,
    totalCommits: r.total_commits,
    aiPct: r.ai_pct,
    aiGeneratedCount: r.ai_generated_count,
    aiAssistedCount: r.ai_assisted_count,
    mixedCount: r.mixed_count,
    humanCount: r.human_count,
  }));
}

export function getTeamAiSnapshots(
  teamId: string,
  days: number
): TeamAiSnapshotRow[] {
  const db = getDb();
  const cutoff = dateDaysAgo(days);

  const rows = db
    .prepare(
      `SELECT id, team_id, team_name, snapshot_date, captured_at, capture_source,
              total_commits, ai_pct, ai_generated_count, ai_assisted_count, mixed_count, human_count
       FROM team_ai_snapshots
       WHERE team_id = ? AND snapshot_date >= ?
       ORDER BY snapshot_date DESC
       LIMIT 100`
    )
    .all(teamId, cutoff) as Array<{
    id: number;
    team_id: string;
    team_name: string;
    snapshot_date: string;
    captured_at: string;
    capture_source: string;
    total_commits: number;
    ai_pct: number;
    ai_generated_count: number;
    ai_assisted_count: number;
    mixed_count: number;
    human_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    teamId: r.team_id,
    teamName: r.team_name,
    snapshotDate: r.snapshot_date,
    capturedAt: r.captured_at,
    captureSource: r.capture_source,
    totalCommits: r.total_commits,
    aiPct: r.ai_pct,
    aiGeneratedCount: r.ai_generated_count,
    aiAssistedCount: r.ai_assisted_count,
    mixedCount: r.mixed_count,
    humanCount: r.human_count,
  }));
}

export function getMemberAiSnapshots(
  teamId: string,
  days: number
): MemberAiSnapshotRow[] {
  const db = getDb();
  const cutoff = dateDaysAgo(days);

  const rows = db
    .prepare(
      `SELECT id, team_id, member_id, member_name, snapshot_date,
              total_commits, avg_ai_score, classification, top_signal
       FROM member_ai_snapshots
       WHERE team_id = ? AND snapshot_date >= ?
       ORDER BY snapshot_date DESC
       LIMIT 500`
    )
    .all(teamId, cutoff) as Array<{
    id: number;
    team_id: string;
    member_id: string;
    member_name: string;
    snapshot_date: string;
    total_commits: number;
    avg_ai_score: number;
    classification: string;
    top_signal: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    teamId: r.team_id,
    memberId: r.member_id,
    memberName: r.member_name,
    snapshotDate: r.snapshot_date,
    totalCommits: r.total_commits,
    avgAiScore: r.avg_ai_score,
    classification: r.classification as AiClassification,
    topSignal: r.top_signal,
  }));
}

export function getTeamAiSnapshotRange(
  teamId: string,
  lookbackDays: number
): TeamAiSnapshotRow | null {
  const db = getDb();
  const cutoff = dateDaysAgo(lookbackDays);

  const row = db
    .prepare(
      `SELECT id, team_id, team_name, snapshot_date, captured_at, capture_source,
              total_commits, ai_pct, ai_generated_count, ai_assisted_count, mixed_count, human_count
       FROM team_ai_snapshots
       WHERE team_id = ? AND snapshot_date >= ?
       ORDER BY snapshot_date DESC
       LIMIT 1`
    )
    .get(teamId, cutoff) as {
    id: number;
    team_id: string;
    team_name: string;
    snapshot_date: string;
    captured_at: string;
    capture_source: string;
    total_commits: number;
    ai_pct: number;
    ai_generated_count: number;
    ai_assisted_count: number;
    mixed_count: number;
    human_count: number;
  } | undefined;

  if (!row) return null;

  return {
    id: row.id,
    teamId: row.team_id,
    teamName: row.team_name,
    snapshotDate: row.snapshot_date,
    capturedAt: row.captured_at,
    captureSource: row.capture_source,
    totalCommits: row.total_commits,
    aiPct: row.ai_pct,
    aiGeneratedCount: row.ai_generated_count,
    aiAssistedCount: row.ai_assisted_count,
    mixedCount: row.mixed_count,
    humanCount: row.human_count,
  };
}

// ── Bulk persist (on-fetch silent write) ─────────────────────────────

export interface AiSnapshotData {
  teamId: string;
  teamName: string;
  totalCommits: number;
  aiPct: number;
  aiGeneratedCount: number;
  aiAssistedCount: number;
  mixedCount: number;
  humanCount: number;
  members: Array<{
    memberId: string;
    memberName: string;
    totalCommits: number;
    avgAiScore: number;
    classification: AiClassification;
    topSignal: string | null;
  }>;
}

export function persistAiSnapshot(
  data: AiSnapshotData,
  source: "on-fetch" | "scheduled" | "backfill" = "on-fetch"
): void {
  try {
    if (hasTeamAiSnapshotToday(data.teamId)) return;

    const db = getDb();
    db.transaction(() => {
      saveTeamAiSnapshot({
        teamId: data.teamId,
        teamName: data.teamName,
        totalCommits: data.totalCommits,
        aiPct: data.aiPct,
        aiGeneratedCount: data.aiGeneratedCount,
        aiAssistedCount: data.aiAssistedCount,
        mixedCount: data.mixedCount,
        humanCount: data.humanCount,
        source,
      });

      for (const member of data.members) {
        saveMemberAiSnapshot({
          teamId: data.teamId,
          memberId: member.memberId,
          memberName: member.memberName,
          totalCommits: member.totalCommits,
          avgAiScore: member.avgAiScore,
          classification: member.classification,
          topSignal: member.topSignal,
        });
      }
    })();
  } catch (err) {
    logger.error("[ai-snapshot] Failed to persist AI snapshot", {
      teamId: data.teamId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
