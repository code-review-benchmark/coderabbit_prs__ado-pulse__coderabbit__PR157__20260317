"use client";

import { useState } from "react";
import type { TeamAiData, RepoBreakdown } from "@/components/CodeInsightsTab";

interface AiKPICardsProps {
  data: TeamAiData;
}

const TIERS = [
  { label: "AI-Generated", className: "badge-ai-high", dotClass: "bg-pulse-green", range: "> 0.70" },
  { label: "AI-Assisted", className: "badge-ai-mid", dotClass: "bg-pulse-teal", range: "0.50 – 0.70" },
  { label: "Mixed", className: "badge-ai-low", dotClass: "bg-pulse-amber", range: "0.30 – 0.50" },
  { label: "Human", className: "badge-human", dotClass: "bg-pulse-neutral", range: "< 0.30" },
] as const;

type TierLabel = typeof TIERS[number]["label"];

const TIER_KEY_MAP: Record<TierLabel, keyof TeamAiData["distribution"]> = {
  "AI-Generated": "aiGenerated",
  "AI-Assisted": "aiAssisted",
  "Mixed": "mixed",
  "Human": "human",
};

function tierPct(dist: TeamAiData["distribution"], total: number, tier: TierLabel): string {
  if (total === 0) return "0%";
  return `${Math.round((dist[TIER_KEY_MAP[tier]] / total) * 100)}%`;
}

function RepoMiniTable({ repos, testId }: { repos: RepoBreakdown[]; testId: string }) {
  if (repos.length === 0) {
    return <p className="text-[12px] text-pulse-dim italic">No data</p>;
  }
  return (
    <table className="w-full text-[12px]" data-testid={testId}>
      <tbody>
        {repos.map((r) => (
          <tr key={r.repoName} className="border-b border-pulse-border last:border-0">
            <td className="py-1 text-pulse-text truncate max-w-[140px]" title={r.repoName}>
              {r.repoName}
            </td>
            <td className="py-1 text-right text-pulse-muted font-mono">{r.aiPct}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AiKPICards({ data }: AiKPICardsProps) {
  const [lowestExpanded, setLowestExpanded] = useState(false);
  const total = data.totalCommitsAnalyzed;
  const activeRepos = new Set([
    ...data.topRepos.map((r) => r.repoName),
    ...data.lowestRepos.map((r) => r.repoName),
  ]).size;

  const lowestVisible = lowestExpanded ? data.lowestRepos : data.lowestRepos.slice(0, 5);

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4" data-testid="ai-kpi-cards">
      {/* Card 1: AI Adoption */}
      <div className="bg-pulse-card border border-pulse-border rounded-lg p-6 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-pulse-muted mb-3">
          AI Adoption
        </p>
        <p className="text-[28px] font-mono font-semibold text-pulse-text leading-none tracking-tight">
          {data.aiAdoptionPct}%
        </p>
        <p className="text-[13px] text-pulse-dim mt-2">of new code committed</p>
        <p className="text-[11px] text-pulse-dim mt-1">
          {total} commits &middot; {activeRepos} repos &middot; {data.period.label}
        </p>
      </div>

      {/* Card 2: Classification */}
      <div className="bg-pulse-card border border-pulse-border rounded-lg p-6 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-pulse-muted mb-3">
          Classification
        </p>
        <table className="w-full text-[12px]" data-testid="classification-table">
          <tbody>
            {TIERS.map((tier) => (
              <tr key={tier.label} className="border-b border-pulse-border last:border-0">
                <td className="py-1">
                  <span className={`inline-block w-1.5 h-1.5 rounded-full ${tier.dotClass} mr-1.5`} />
                  <span className="text-pulse-text">{tier.label}</span>
                </td>
                <td className="py-1 text-pulse-dim text-right">{tier.range}</td>
                <td className="py-1 text-pulse-text font-mono text-right w-10">
                  {tierPct(data.distribution, total, tier.label)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Card 3: Top 5 AI-Heavy Repos */}
      <div className="bg-pulse-card border border-pulse-border rounded-lg p-6 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-pulse-muted mb-3">
          Top 5 AI-Heavy Repos
        </p>
        <RepoMiniTable repos={data.topRepos.slice(0, 5)} testId="top-repos-table" />
        <p className="text-[11px] text-pulse-dim mt-2">active repos only</p>
      </div>

      {/* Card 4: Lowest AI Repos */}
      <div className="bg-pulse-card border border-pulse-border rounded-lg p-6 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-pulse-muted mb-3">
          Lowest AI Repos
        </p>
        <RepoMiniTable repos={lowestVisible} testId="lowest-repos-table" />
        {data.lowestRepos.length > 5 && (
          <button
            onClick={() => setLowestExpanded(!lowestExpanded)}
            className="text-[11px] text-pulse-accent hover:underline mt-1 cursor-pointer"
          >
            {lowestExpanded ? "Show less" : `Show all ${data.lowestRepos.length}`}
          </button>
        )}
        <p className="text-[11px] text-pulse-dim mt-2">active repos only</p>
      </div>
    </div>
  );
}
