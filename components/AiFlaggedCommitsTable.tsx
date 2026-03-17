"use client";

import type { CommitAiData } from "@/components/CodeInsightsTab";
import type { AiClassification } from "@/lib/ai/types";
import { SectionCard } from "@/components/ui/SectionCard";

interface AiFlaggedCommitsTableProps {
  commits: CommitAiData[];
  selectedAuthor?: string | null;
  onClearAuthor?: () => void;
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

function classificationBadge(c: AiClassification): string {
  switch (c) {
    case "AI-Generated": return "badge-ai-high";
    case "AI-Assisted": return "badge-ai-mid";
    case "Mixed": return "badge-ai-low";
    case "Human": return "badge-human";
  }
}

export function AiFlaggedCommitsTable({ commits, selectedAuthor, onClearAuthor }: AiFlaggedCommitsTableProps) {
  const displayCommits = selectedAuthor ? commits : commits.slice(0, 15);

  const title = selectedAuthor
    ? `Commits by ${selectedAuthor}`
    : "Top AI-Flagged Commits";
  const subtitle = selectedAuthor
    ? `All ${commits.length} commits in window — click developer name to clear`
    : "Highest AI-likelihood commits in window / top 15";

  return (
    <SectionCard
      title={title}
      subtitle={subtitle}
    >
      {selectedAuthor && (
        <div className="flex items-center gap-2 px-5 py-2 bg-pulse-hover border-b border-pulse-border">
          <span className="text-[12px] text-pulse-muted">Filtering by:</span>
          <span className="text-[12px] font-medium text-pulse-text">{selectedAuthor}</span>
          <button
            type="button"
            onClick={onClearAuthor}
            className="ml-auto text-[11px] text-pulse-muted hover:text-pulse-text cursor-pointer underline"
          >
            Clear filter
          </button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]" data-testid="ai-flagged-commits-table">
          <thead>
            <tr className="border-b border-pulse-border">
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Repo</th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Date</th>
              {!selectedAuthor && (
                <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Author</th>
              )}
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Message</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">AI Score</th>
              <th className="px-5 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Classification</th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Signals</th>
              <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-pulse-muted">Commit</th>
            </tr>
          </thead>
          <tbody>
            {displayCommits.length === 0 && (
              <tr>
                <td colSpan={selectedAuthor ? 7 : 8} className="px-5 py-6 text-center text-pulse-dim text-[13px]">
                  {selectedAuthor ? `No commits found for ${selectedAuthor}` : "No flagged commits found"}
                </td>
              </tr>
            )}
            {displayCommits.map((c) => (
              <tr key={c.commitId} className="border-b border-pulse-border last:border-0 hover:bg-pulse-hover transition-colors">
                <td className="px-5 py-2.5 text-pulse-text font-medium whitespace-nowrap">{c.repoName}</td>
                <td className="px-5 py-2.5 text-pulse-muted whitespace-nowrap">{formatDate(c.date)}</td>
                {!selectedAuthor && (
                  <td className="px-5 py-2.5 text-pulse-text whitespace-nowrap">{c.author}</td>
                )}
                <td className="px-5 py-2.5 text-pulse-muted max-w-[200px] truncate" title={c.message}>
                  {truncate(c.message, 50)}
                </td>
                <td className={`px-5 py-2.5 text-right font-mono font-medium whitespace-nowrap ${scoreColor(c.score)}`}>
                  {c.score.toFixed(2)}
                </td>
                <td className="px-5 py-2.5 text-right">
                  <span className={classificationBadge(c.classification)}>{c.classification}</span>
                </td>
                <td className="px-5 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {c.signals.map((s) => (
                      <span key={s} className="signal-pill">{s}</span>
                    ))}
                  </div>
                </td>
                <td className="px-5 py-2.5 whitespace-nowrap">
                  <a
                    href={c.commitUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-pulse-accent hover:underline font-mono text-[12px]"
                    title={c.commitId}
                  >
                    {c.commitId.slice(0, 7)}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
