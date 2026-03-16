"use client";

import type { RepoBreakdown } from "@/components/CodeInsightsTab";
import { SectionCard } from "@/components/ui/SectionCard";

interface AiRepoTableProps {
  repos: RepoBreakdown[];
}

function classifyRepo(aiPct: number): { label: string; badge: string } {
  if (aiPct >= 70) return { label: "AI-Generated", badge: "badge-ai-high" };
  if (aiPct >= 50) return { label: "AI-Assisted", badge: "badge-ai-mid" };
  if (aiPct >= 30) return { label: "Mixed", badge: "badge-ai-low" };
  return { label: "Human", badge: "badge-human" };
}

export function AiRepoTable({ repos }: AiRepoTableProps) {
  const sorted = [...repos].sort((a, b) => b.aiPct - a.aiPct);

  return (
    <SectionCard
      title="Repository AI Breakdown"
      subtitle="Repos with commits in window"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]" data-testid="ai-repo-table">
          <thead>
            <tr className="border-b border-pulse-border">
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Repository</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Commits</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">AI %</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Classification</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-center text-pulse-dim text-[13px]">
                  No repository data available
                </td>
              </tr>
            )}
            {sorted.map((r) => {
              const { label, badge } = classifyRepo(r.aiPct);
              return (
                <tr key={r.repoName} className="border-b border-pulse-border last:border-0 hover:bg-pulse-hover transition-colors">
                  <td className="px-5 py-2.5 text-pulse-text font-medium">{r.repoName}</td>
                  <td className="px-5 py-2.5 text-right text-pulse-muted font-mono">{r.total}</td>
                  <td className="px-5 py-2.5 text-right font-mono font-medium text-pulse-text">{r.aiPct}%</td>
                  <td className="px-5 py-2.5 text-right">
                    <span className={badge}>{label}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
