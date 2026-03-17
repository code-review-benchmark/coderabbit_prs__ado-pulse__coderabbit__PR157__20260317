import { NextRequest, NextResponse } from "next/server";
import { extractConfig, jsonWithCache, handleApiError } from "@/lib/ado/helpers";
import { parseRange, resolveRange } from "@/lib/dateRange";
import { orchestrateAiScoring } from "@/lib/ai/orchestrate";

export async function GET(request: NextRequest) {
  const configOrError = await extractConfig(request);
  if (configOrError instanceof NextResponse) return configOrError;

  try {
    const searchParams = request.nextUrl.searchParams;
    const teamName = searchParams.get("team") || "";
    const range = parseRange(searchParams.get("range"));
    const { from, to, days, label } = resolveRange(range);
    const limitParam = parseInt(searchParams.get("limit") || "50", 10);
    const limit = Math.min(Math.max(isNaN(limitParam) ? 50 : limitParam, 1), 200);
    const authorFilter = searchParams.get("author") || "";

    if (!teamName) {
      return NextResponse.json({ error: "No team specified" }, { status: 400 });
    }

    const result = await orchestrateAiScoring(configOrError, teamName, from);

    // When filtering by author, return ALL their commits (including Human);
    // otherwise filter non-human commits only (top AI-flagged view)
    const filtered = authorFilter
      ? result.scoredCommits.filter(
          (c) => c.author.toLowerCase() === authorFilter.toLowerCase()
        )
      : result.scoredCommits.filter(
          (c) => c.score.classification !== "Human"
        );

    const { org, project } = configOrError;
    const flaggedCommits = filtered
      .sort((a, b) => b.score.combined - a.score.combined)
      .slice(0, authorFilter ? undefined : limit)
      .map((c) => ({
        commitId: c.commitId,
        repoName: c.repoName,
        author: c.author,
        message: c.message,
        date: c.date,
        score: c.score.combined,
        classification: c.score.classification,
        commitUrl: `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_git/${encodeURIComponent(c.repoName)}/commit/${c.commitId}`,
        signals: [
          ...c.score.codeSignals.filter((s) => s.fired).map((s) => s.signal),
          ...c.score.commitSignals.filter((s) => s.fired).map((s) => s.signal),
        ],
      }));

    return jsonWithCache({
      period: { days, from: from.toISOString(), to: to.toISOString(), label },
      team: { name: result.teamName },
      commits: flaggedCommits,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
