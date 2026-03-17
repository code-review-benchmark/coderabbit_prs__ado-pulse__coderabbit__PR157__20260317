"use client";

import type { MemberAiData } from "@/components/CodeInsightsTab";
import type { AiClassification } from "@/lib/ai/types";
import { SectionCard } from "@/components/ui/SectionCard";

interface AiDeveloperTableProps {
  members: MemberAiData[];
  teamName: string;
  periodLabel: string;
  selectedDeveloper?: string | null;
  onSelectDeveloper?: (name: string | null) => void;
}

function classificationBadge(c: AiClassification): string {
  switch (c) {
    case "AI-Generated": return "badge-ai-high";
    case "AI-Assisted": return "badge-ai-mid";
    case "Mixed": return "badge-ai-low";
    case "Human": return "badge-human";
  }
}

function scoreColor(score: number): string {
  if (score >= 0.70) return "text-pulse-green";
  if (score >= 0.50) return "text-pulse-teal";
  if (score >= 0.30) return "text-pulse-amber";
  return "text-pulse-neutral";
}

export function AiDeveloperTable({ members, teamName, periodLabel, selectedDeveloper, onSelectDeveloper }: AiDeveloperTableProps) {
  const sorted = [...members].sort((a, b) => b.aiScore - a.aiScore);

  return (
    <SectionCard
      title="Developer AI Breakdown"
      subtitle={`${teamName} / ${periodLabel}`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]" data-testid="ai-developer-table">
          <thead>
            <tr className="border-b border-pulse-border">
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Developer</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Commits</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">AI Score</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Classification</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-center text-pulse-dim text-[13px]">
                  No developer data available
                </td>
              </tr>
            )}
            {sorted.map((m, idx) => {
              const isSelected = selectedDeveloper === m.displayName;
              return (
              <tr key={`${m.displayName}-${idx}`} className={`border-b border-pulse-border last:border-0 hover:bg-pulse-hover transition-colors ${isSelected ? "bg-pulse-hover ring-1 ring-pulse-accent" : ""}`}>
                <td className="px-5 py-2.5 font-medium">
                  <button
                    type="button"
                    className={`text-left hover:underline cursor-pointer ${isSelected ? "text-pulse-accent font-semibold" : "text-pulse-text"}`}
                    onClick={() => onSelectDeveloper?.(isSelected ? null : m.displayName)}
                    title={isSelected ? "Clear filter" : `Show all commits by ${m.displayName}`}
                  >
                    {m.displayName}
                  </button>
                </td>
                <td className="px-5 py-2.5 text-right text-pulse-muted font-mono">{m.commits}</td>
                <td className={`px-5 py-2.5 text-right font-mono font-medium ${scoreColor(m.aiScore)}`}>
                  {m.aiScore.toFixed(2)}
                </td>
                <td className="px-5 py-2.5 text-right">
                  <span className={classificationBadge(m.classification)}>{m.classification}</span>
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
