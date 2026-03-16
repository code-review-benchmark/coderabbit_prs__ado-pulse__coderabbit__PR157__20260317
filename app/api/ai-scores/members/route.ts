import { NextRequest, NextResponse, after } from "next/server";
import { extractConfig, jsonWithCache, handleApiError } from "@/lib/ado/helpers";
import { parseRange, resolveRange } from "@/lib/dateRange";
import { orchestrateAiScoring } from "@/lib/ai/orchestrate";
import { persistAiSnapshot } from "@/lib/aiSnapshots";
import { classify, DEFAULT_THRESHOLDS } from "@/lib/ai/scorer";
import { readSettings } from "@/lib/settings";

export async function GET(request: NextRequest) {
  const configOrError = await extractConfig(request);
  if (configOrError instanceof NextResponse) return configOrError;

  try {
    const searchParams = request.nextUrl.searchParams;
    const teamName = searchParams.get("team") || "";
    const range = parseRange(searchParams.get("range"));
    const { from, to, days, label } = resolveRange(range);

    if (!teamName) {
      return NextResponse.json({ error: "No team specified" }, { status: 400 });
    }

    const result = await orchestrateAiScoring(configOrError, teamName, from);
    const commits = result.scoredCommits;

    const settings = await readSettings();
    const thresholds = { ...DEFAULT_THRESHOLDS, ...settings.aiSmells?.thresholds };

    // Group by author
    const memberMap = new Map<string, { displayName: string; scores: number[] }>();
    for (const c of commits) {
      const key = c.authorId || c.author;
      let member = memberMap.get(key);
      if (!member) {
        member = { displayName: c.author, scores: [] };
        memberMap.set(key, member);
      }
      member.scores.push(c.score.combined);
    }

    const members = [...memberMap.entries()].map(([, m]) => {
      const avg = m.scores.length > 0
        ? m.scores.reduce((a, b) => a + b, 0) / m.scores.length
        : 0;
      return {
        displayName: m.displayName,
        commits: m.scores.length,
        aiScore: Math.round(avg * 100) / 100,
        classification: classify(avg, thresholds),
      };
    }).sort((a, b) => b.aiScore - a.aiScore);

    // Snapshot persistence in after()
    after(() => {
      if (result.totalCommitsAnalyzed === 0) return;

      const distribution = { human: 0, mixed: 0, aiAssisted: 0, aiGenerated: 0 };
      for (const c of commits) {
        const cls = classify(c.score.combined, thresholds);
        switch (cls) {
          case "Human": distribution.human++; break;
          case "Mixed": distribution.mixed++; break;
          case "AI-Assisted": distribution.aiAssisted++; break;
          case "AI-Generated": distribution.aiGenerated++; break;
        }
      }

      const total = result.totalCommitsAnalyzed;
      const aiPct = total > 0
        ? Math.round(((distribution.aiGenerated + distribution.aiAssisted) / total) * 10000) / 100
        : 0;

      const memberSnapshotMap = new Map<string, { id: string; name: string; scores: number[] }>();
      for (const c of commits) {
        const key = c.authorId || c.author;
        let m = memberSnapshotMap.get(key);
        if (!m) {
          m = { id: key, name: c.author, scores: [] };
          memberSnapshotMap.set(key, m);
        }
        m.scores.push(c.score.combined);
      }

      const memberSnapshots = [...memberSnapshotMap.values()].map((m) => {
        const avg = m.scores.length > 0
          ? m.scores.reduce((a, b) => a + b, 0) / m.scores.length
          : 0;
        return {
          memberId: m.id,
          memberName: m.name,
          totalCommits: m.scores.length,
          avgAiScore: Math.round(avg * 100) / 100,
          classification: classify(avg, thresholds),
          topSignal: null,
        };
      });

      persistAiSnapshot({
        teamId: result.teamId,
        teamName: result.teamName,
        totalCommits: total,
        aiPct,
        aiGeneratedCount: distribution.aiGenerated,
        aiAssistedCount: distribution.aiAssisted,
        mixedCount: distribution.mixed,
        humanCount: distribution.human,
        members: memberSnapshots,
      });
    });

    return jsonWithCache({
      period: { days, from: from.toISOString(), to: to.toISOString(), label },
      team: { name: result.teamName },
      members,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
