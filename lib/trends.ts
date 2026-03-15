import { getDb } from "@/lib/db";
import { dateDaysAgo } from "@/lib/dateUtils";

// ── Types ────────────────────────────────────────────────────────

// Shared base for daily/weekly trend data. Using a single base type
// instead of DailyPRTrend[] | WeeklyPRTrend[] unions avoids recharts
// ChartData<T> generic narrowing issues (broke in recharts 3.8.0).
export interface BasePRTrend {
  totalPRs: number;
  activeContributors: number;
  alignmentScore: number | null;
  [key: string]: string | number | null;
}

export interface WeeklyPRTrend extends BasePRTrend {
  weekStart: string; // ISO Monday YYYY-MM-DD
  weekLabel: string; // e.g. "Feb 17"
}

export interface DailyPRTrend extends BasePRTrend {
  date: string; // YYYY-MM-DD
  dateLabel: string; // e.g. "Feb 17"
}

export interface SprintComparison {
  current: SprintMetrics;
  previous: SprintMetrics;
  delta: SprintDelta;
}

export interface SprintMetrics {
  totalPRs: number;
  avgPRAgeDays: number;
  alignmentScore: number | null;
  days: number;
}

export interface SprintDelta {
  totalPRs: number;
  avgPRAgeDays: number;
  alignmentScore: number | null;
}

export interface WeeklyHoursTrend {
  weekStart: string;
  weekLabel: string;
  totalHours: number;
  capExHours: number;
  opExHours: number;
}

export interface PerPersonDailyPoint {
  date: string;
  dateLabel: string;
  [memberDisplayName: string]: string | number;
}

// ── Helpers ──────────────────────────────────────────────────────

function safeJsonParse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Get the ISO Monday for a given date string */
function getISOMonday(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday = 1
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function formatWeekLabel(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

// ── Per-Person Buckets ───────────────────────────────────────────

export function buildPerPersonBuckets(
  prs: Array<{ closedDate: string; createdBy: { uniqueName: string; displayName: string } }>,
  members: Array<{ uniqueName: string; displayName: string }>,
  startDate: string,
  endDate: string
): PerPersonDailyPoint[] {
  // Build uniqueName → displayName map (use first seen displayName per uniqueName)
  const nameMap = new Map<string, string>();
  for (const m of members) {
    const key = m.uniqueName.toLowerCase();
    if (!nameMap.has(key)) nameMap.set(key, m.displayName);
  }

  // Group PRs by date + uniqueName
  const counts = new Map<string, Map<string, number>>();
  for (const pr of prs) {
    if (!pr.closedDate) continue;
    const date = pr.closedDate.slice(0, 10);
    if (date < startDate || date > endDate) continue;
    const key = pr.createdBy.uniqueName.toLowerCase();
    if (!nameMap.has(key)) continue;
    if (!counts.has(date)) counts.set(date, new Map());
    const dayMap = counts.get(date)!;
    dayMap.set(key, (dayMap.get(key) ?? 0) + 1);
  }

  // Collect unique display names
  const displayNames = [...new Set(nameMap.values())];

  // Zero-fill all dates for all members
  const result: PerPersonDailyPoint[] = [];
  const start = new Date(startDate + "T00:00:00Z");
  const end = new Date(endDate + "T00:00:00Z");

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const dateStr = d.toISOString().slice(0, 10);
    const dayMap = counts.get(dateStr);
    const point: PerPersonDailyPoint = {
      date: dateStr,
      dateLabel: formatWeekLabel(dateStr),
    };
    // Sum counts for all uniqueNames that share the same displayName
    for (const dn of displayNames) {
      let total = 0;
      if (dayMap) {
        for (const [uniqueKey, displayName] of nameMap) {
          if (displayName === dn) total += dayMap.get(uniqueKey) ?? 0;
        }
      }
      point[dn] = total;
    }
    result.push(point);
  }

  return result;
}

// ── PR Trends ────────────────────────────────────────────────────

export function aggregateWeeklyPRTrends(
  org: string,
  project: string,
  team: string,
  weeks = 4
): WeeklyPRTrend[] {
  const db = getDb();
  const cutoff = dateDaysAgo(weeks * 7);

  const rows = db
    .prepare(
      `SELECT snapshot_date, metrics_json
       FROM team_pr_snapshots
       WHERE org = ? AND project = ? AND team_slug = ? AND snapshot_date >= ?
       ORDER BY snapshot_date ASC`
    )
    .all(org, project, team, cutoff) as Array<{
    snapshot_date: string;
    metrics_json: string;
  }>;

  // Group by ISO week
  const weekMap = new Map<
    string,
    { totalPRs: number[]; contributors: number[]; alignment: number[] }
  >();

  for (const row of rows) {
    const monday = getISOMonday(row.snapshot_date);
    if (!weekMap.has(monday)) {
      weekMap.set(monday, { totalPRs: [], contributors: [], alignment: [] });
    }
    const bucket = weekMap.get(monday)!;
    const metrics = safeJsonParse(row.metrics_json) as Record<string, unknown> | null;
    if (!metrics) continue;

    // Look for metrics at top level or nested under .team
    const team = (metrics.team as Record<string, unknown>) ?? metrics;
    if (typeof team.totalPRs === "number") bucket.totalPRs.push(team.totalPRs);
    if (typeof team.activeContributors === "number")
      bucket.contributors.push(team.activeContributors);

    // Alignment score may be at top level or nested
    const alignmentScore =
      typeof metrics.alignmentScore === "number"
        ? metrics.alignmentScore
        : typeof team.alignmentScore === "number"
          ? team.alignmentScore
          : null;
    if (alignmentScore !== null) bucket.alignment.push(alignmentScore);
  }

  // Convert to sorted array, using the latest value per week (most recent snapshot)
  return [...weekMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, data]) => ({
      weekStart,
      weekLabel: formatWeekLabel(weekStart),
      totalPRs: data.totalPRs.length > 0 ? data.totalPRs[data.totalPRs.length - 1] : 0,
      activeContributors:
        data.contributors.length > 0
          ? data.contributors[data.contributors.length - 1]
          : 0,
      alignmentScore:
        data.alignment.length > 0
          ? data.alignment[data.alignment.length - 1]
          : null,
    }));
}

// ── Daily PR Trends ─────────────────────────────────────────────

export function aggregateDailyPRTrends(
  org: string,
  project: string,
  team: string,
  days = 14,
  opts?: { startDate?: string; endDate?: string }
): DailyPRTrend[] {
  const db = getDb();

  // Calendar-anchored range takes precedence over trailing-day window
  const rangeStart = opts?.startDate ?? dateDaysAgo(days - 1);
  const rangeEnd = opts?.endDate ?? dateDaysAgo(0);

  const rows = db
    .prepare(
      `SELECT snapshot_date, metrics_json
       FROM team_pr_snapshots
       WHERE org = ? AND project = ? AND team_slug = ? AND snapshot_date >= ? AND snapshot_date <= ?
       ORDER BY snapshot_date ASC`
    )
    .all(org, project, team, rangeStart, rangeEnd) as Array<{
    snapshot_date: string;
    metrics_json: string;
  }>;

  // Group by calendar date, keep latest snapshot per day
  const dayMap = new Map<
    string,
    { totalPRs: number; activeContributors: number; alignmentScore: number | null }
  >();

  for (const row of rows) {
    const date = row.snapshot_date;
    const metrics = safeJsonParse(row.metrics_json) as Record<string, unknown> | null;
    if (!metrics) continue;

    const teamData = (metrics.team as Record<string, unknown>) ?? metrics;
    const totalPRs = typeof teamData.totalPRs === "number" ? teamData.totalPRs : 0;
    const activeContributors =
      typeof teamData.activeContributors === "number" ? teamData.activeContributors : 0;
    const alignmentScore =
      typeof metrics.alignmentScore === "number"
        ? metrics.alignmentScore
        : typeof teamData.alignmentScore === "number"
          ? teamData.alignmentScore
          : null;

    // Overwrite — rows are ordered ASC, so last write = latest snapshot
    dayMap.set(date, { totalPRs, activeContributors, alignmentScore });
  }

  // Zero-fill all dates in the range (inclusive)
  const result: DailyPRTrend[] = [];
  const startDate = new Date(rangeStart + "T00:00:00Z");
  const endDate = new Date(rangeEnd + "T00:00:00Z");

  for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
    const dateStr = d.toISOString().slice(0, 10);
    const existing = dayMap.get(dateStr);
    result.push({
      date: dateStr,
      dateLabel: formatWeekLabel(dateStr),
      totalPRs: existing?.totalPRs ?? 0,
      activeContributors: existing?.activeContributors ?? 0,
      alignmentScore: existing?.alignmentScore ?? null,
    });
  }

  return result;
}

// ── Sprint Comparison ────────────────────────────────────────────

export function aggregateSprintComparison(
  org: string,
  project: string,
  team: string,
  sprintDays = 14
): SprintComparison | null {
  const db = getDb();
  const currentCutoff = dateDaysAgo(sprintDays);
  const previousCutoff = dateDaysAgo(sprintDays * 2);

  const rows = db
    .prepare(
      `SELECT snapshot_date, metrics_json
       FROM team_pr_snapshots
       WHERE org = ? AND project = ? AND team_slug = ? AND snapshot_date >= ?
       ORDER BY snapshot_date ASC`
    )
    .all(org, project, team, previousCutoff) as Array<{
    snapshot_date: string;
    metrics_json: string;
  }>;

  if (rows.length === 0) return null;

  const currentRows = rows.filter((r) => r.snapshot_date >= currentCutoff);
  const previousRows = rows.filter(
    (r) => r.snapshot_date < currentCutoff && r.snapshot_date >= previousCutoff
  );

  if (currentRows.length === 0 && previousRows.length === 0) return null;

  function extractSprintMetrics(
    sprintRows: typeof rows,
    days: number
  ): SprintMetrics {
    if (sprintRows.length === 0) {
      return { totalPRs: 0, avgPRAgeDays: 0, alignmentScore: null, days };
    }
    // Use the latest snapshot in the sprint
    const latest = sprintRows[sprintRows.length - 1];
    const metrics = safeJsonParse(latest.metrics_json) as Record<string, unknown> | null;
    if (!metrics) {
      return { totalPRs: 0, avgPRAgeDays: 0, alignmentScore: null, days };
    }

    const teamData = (metrics.team as Record<string, unknown>) ?? metrics;
    const totalPRs = typeof teamData.totalPRs === "number" ? teamData.totalPRs : 0;
    const avgPRAgeDays =
      typeof teamData.avgPRAgeDays === "number" ? teamData.avgPRAgeDays : 0;
    const alignmentScore =
      typeof metrics.alignmentScore === "number"
        ? metrics.alignmentScore
        : typeof teamData.alignmentScore === "number"
          ? teamData.alignmentScore
          : null;

    return { totalPRs, avgPRAgeDays, alignmentScore, days };
  }

  const current = extractSprintMetrics(currentRows, sprintDays);
  const previous = extractSprintMetrics(previousRows, sprintDays);

  return {
    current,
    previous,
    delta: {
      totalPRs: current.totalPRs - previous.totalPRs,
      avgPRAgeDays: current.avgPRAgeDays - previous.avgPRAgeDays,
      alignmentScore:
        current.alignmentScore !== null && previous.alignmentScore !== null
          ? current.alignmentScore - previous.alignmentScore
          : null,
    },
  };
}

// ── Weekly Hours Trends ──────────────────────────────────────────

export function aggregateWeeklyHoursTrends(
  org: string,
  weeks = 4
): WeeklyHoursTrend[] {
  const db = getDb();
  const cutoff = dateDaysAgo(weeks * 7);

  const rows = db
    .prepare(
      `SELECT snapshot_date, hours_json
       FROM time_tracking_snapshots
       WHERE org = ? AND member_id = '_team_response_' AND snapshot_date >= ?
       ORDER BY snapshot_date ASC`
    )
    .all(org, cutoff) as Array<{
    snapshot_date: string;
    hours_json: string;
  }>;

  // Group by ISO week
  const weekMap = new Map<
    string,
    { totalHours: number[]; capEx: number[]; opEx: number[] }
  >();

  for (const row of rows) {
    const monday = getISOMonday(row.snapshot_date);
    if (!weekMap.has(monday)) {
      weekMap.set(monday, { totalHours: [], capEx: [], opEx: [] });
    }
    const bucket = weekMap.get(monday)!;
    const hours = safeJsonParse(row.hours_json) as Record<string, unknown> | null;
    if (!hours) continue;

    // Look in summary or top-level
    const summary = (hours.summary as Record<string, unknown>) ?? hours;
    if (typeof summary.totalHours === "number")
      bucket.totalHours.push(summary.totalHours);
    if (typeof summary.capExHours === "number") bucket.capEx.push(summary.capExHours);
    if (typeof summary.opExHours === "number") bucket.opEx.push(summary.opExHours);
  }

  return [...weekMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, data]) => ({
      weekStart,
      weekLabel: formatWeekLabel(weekStart),
      totalHours:
        data.totalHours.length > 0
          ? data.totalHours[data.totalHours.length - 1]
          : 0,
      capExHours:
        data.capEx.length > 0 ? data.capEx[data.capEx.length - 1] : 0,
      opExHours: data.opEx.length > 0 ? data.opEx[data.opEx.length - 1] : 0,
    }));
}
