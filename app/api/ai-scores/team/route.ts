import { NextRequest, NextResponse, after } from "next/server";
import { extractConfig, jsonWithCache, handleApiError } from "@/lib/ado/helpers";
import { parseRange, resolveRange } from "@/lib/dateRange";
import { orchestrateAiScoring } from "@/lib/ai/orchestrate";
import { persistAiSnapshot } from "@/lib/aiSnapshots";
import { classify, DEFAULT_THRESHOLDS } from "@/lib/ai/scorer";
import { readSettings } from "@/lib/settings";

interface RepoBreakdown {
  repoName: string;
  total: number;
  human: number;
  mixed: number;
  aiAssisted: number;
  aiGenerated: number;
  aiPct: number;
}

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
    const total = result.totalCommitsAnalyzed;

    // Overall distribution
    const distribution = { human: 0, mixed: 0, aiAssisted: 0, aiGenerated: 0 };
    for (const c of commits) {
      switch (c.score.classification) {
        case "Human": distribution.human++; break;
        case "Mixed": distribution.mixed++; break;
        case "AI-Assisted": distribution.aiAssisted++; break;
        case "AI-Generated": distribution.aiGenerated++; break;
      }
    }

    const aiAdoptionPct = total > 0
      ? Math.round(((distribution.aiGenerated + distribution.aiAssisted) / total) * 10000) / 100
      : 0;

    // Per-repo breakdown
    const repoMap = new Map<string, RepoBreakdown>();
    for (const c of commits) {
      let repo = repoMap.get(c.repoName);
      if (!repo) {
        repo = { repoName: c.repoName, total: 0, human: 0, mixed: 0, aiAssisted: 0, aiGenerated: 0, aiPct: 0 };
        repoMap.set(c.repoName, repo);
      }
      repo.total++;
      switch (c.score.classification) {
        case "Human": repo.human++; break;
        case "Mixed": repo.mixed++; break;
        case "AI-Assisted": repo.aiAssisted++; break;
        case "AI-Generated": repo.aiGenerated++; break;
      }
    }

    for (const repo of repoMap.values()) {
      repo.aiPct = repo.total > 0
        ? Math.round(((repo.aiGenerated + repo.aiAssisted) / repo.total) * 10000) / 100
        : 0;
    }

    const allRepos = [...repoMap.values()];
    const topRepos = [...allRepos].sort((a, b) => b.aiPct - a.aiPct).slice(0, 5);
    const lowestRepos = [...allRepos].sort((a, b) => a.aiPct - b.aiPct).slice(0, 10);

    // Snapshot persistence in after()
    after(async () => {
      if (total === 0) return;

      const settings = await readSettings();
      const thresholds = { ...DEFAULT_THRESHOLDS, ...settings.aiSmells?.thresholds };

      // Build member data for snapshot
      const memberMap = new Map<string, { id: string; name: string; scores: number[] }>();
      for (const c of commits) {
        let member = memberMap.get(c.authorId);
        if (!member) {
          member = { id: c.authorId, name: c.author, scores: [] };
          memberMap.set(c.authorId, member);
        }
        member.scores.push(c.score.combined);
      }

      const members = [...memberMap.values()].map((m) => {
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
        aiPct: aiAdoptionPct,
        aiGeneratedCount: distribution.aiGenerated,
        aiAssistedCount: distribution.aiAssisted,
        mixedCount: distribution.mixed,
        humanCount: distribution.human,
        members,
      });
    });

    return jsonWithCache({
      period: { days, from: from.toISOString(), to: to.toISOString(), label },
      team: { name: result.teamName },
      totalCommitsAnalyzed: total,
      aiAdoptionPct,
      distribution,
      topRepos,
      lowestRepos,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
