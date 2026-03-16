"use client";

import type { CommitAiData } from "@/components/CodeInsightsTab";
import { SectionCard } from "@/components/ui/SectionCard";

interface AiFlaggedCommitsTableProps {
  commits: CommitAiData[];
}

function scoreColor(score: number): string {
  if (score >= 0.70) return "text-pulse-green";
  if (score >= 0.50) return "text-pulse-teal";
  if (score >= 0.30) return "text-pulse-amber";
  return "text-pulse-neutral";
}

function truncate(str: string, max: number): string {
  return str.length > max ? str.slice(0, max) + "..." : str;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function AiFlaggedCommitsTable({ commits }: AiFlaggedCommitsTableProps) {
  const top15 = commits.slice(0, 15);

  return (
    <SectionCard
      title="Top AI-Flagged Commits"
      subtitle="Highest AI-likelihood commits in window / top 15"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]" data-testid="ai-flagged-commits-table">
          <thead>
            <tr className="border-b border-pulse-border">
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Repo</th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Date</th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Author</th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Message</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">AI Score</th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Signals</th>
            </tr>
          </thead>
          <tbody>
            {top15.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-6 text-center text-pulse-dim text-[13px]">
                  No flagged commits found
                </td>
              </tr>
            )}
            {top15.map((c) => (
              <tr key={c.commitId} className="border-b border-pulse-border last:border-0 hover:bg-pulse-hover transition-colors">
                <td className="px-5 py-2.5 text-pulse-text font-medium whitespace-nowrap">{c.repoName}</td>
                <td className="px-5 py-2.5 text-pulse-muted whitespace-nowrap">{formatDate(c.date)}</td>
                <td className="px-5 py-2.5 text-pulse-text whitespace-nowrap">{c.author}</td>
                <td className="px-5 py-2.5 text-pulse-muted max-w-[200px] truncate" title={c.message}>
                  {truncate(c.message, 50)}
                </td>
                <td className={`px-5 py-2.5 text-right font-mono font-medium whitespace-nowrap ${scoreColor(c.score)}`}>
                  {c.score.toFixed(2)}
                </td>
                <td className="px-5 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {c.signals.map((s) => (
                      <span key={s} className="signal-pill">{s}</span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
