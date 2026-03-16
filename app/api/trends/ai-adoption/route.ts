import { NextRequest, NextResponse } from "next/server";
import { extractConfig, jsonWithCache, handleApiError } from "@/lib/ado/helpers";
import { getTeamAiSnapshotsByName } from "@/lib/aiSnapshots";

export async function GET(request: NextRequest) {
  const configOrError = await extractConfig(request);
  if (configOrError instanceof NextResponse) return configOrError;

  try {
    const searchParams = request.nextUrl.searchParams;
    const team = searchParams.get("team") || "";
    const daysParam = parseInt(searchParams.get("days") ?? "90", 10);
    const days = Math.min(Math.max(Number.isNaN(daysParam) ? 90 : daysParam, 1), 365);

    if (!team) {
      return NextResponse.json({ error: "Missing team parameter" }, { status: 400 });
    }

    const snapshots = getTeamAiSnapshotsByName(team, days);

    const points = snapshots.map((s) => ({
      date: s.snapshotDate,
      aiPct: s.aiPct,
      totalCommits: s.totalCommits,
      aiGenerated: s.aiGeneratedCount,
      aiAssisted: s.aiAssistedCount,
      mixed: s.mixedCount,
      human: s.humanCount,
    }));

    return jsonWithCache({ points, days });
  } catch (error) {
    return handleApiError(error);
  }
}
