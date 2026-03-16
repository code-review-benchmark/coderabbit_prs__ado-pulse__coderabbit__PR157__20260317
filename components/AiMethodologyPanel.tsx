"use client";

import { useState } from "react";

export function AiMethodologyPanel() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-pulse-card border border-pulse-border rounded-lg shadow-sm overflow-hidden" data-testid="methodology-panel">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-5 py-3 text-left cursor-pointer hover:bg-pulse-hover transition-colors"
        aria-expanded={expanded}
      >
        <svg
          className={`w-3.5 h-3.5 text-pulse-muted transition-transform duration-200 ${expanded ? "rotate-90" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
        <span className="text-[13px] font-semibold text-pulse-text">Methodology</span>
        <span className="text-[11px] text-pulse-dim ml-1">
          — Heuristic-based pattern matching, not a classifier
        </span>
      </button>

      {expanded && (
        <div className="px-5 pb-5 border-t border-pulse-border pt-4" data-testid="methodology-content">
          {/* What we measure */}
          <div className="mb-4">
            <h4 className="text-[12px] font-semibold text-pulse-text uppercase tracking-wide mb-2">
              What we measure
            </h4>
            <p className="text-[13px] text-pulse-muted leading-relaxed">
              New code committed during the selected time window — not the full codebase.
              Each commit&apos;s diff is analyzed for patterns commonly associated with
              AI-generated code.
            </p>
          </div>

          {/* How scoring works */}
          <div className="mb-4">
            <h4 className="text-[12px] font-semibold text-pulse-text uppercase tracking-wide mb-2">
              How scoring works
            </h4>
            <p className="text-[13px] text-pulse-muted leading-relaxed mb-2">
              Combined score = <span className="font-mono text-pulse-text">65% code signals + 35% commit message signals</span>
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Code signals */}
              <div>
                <p className="text-[11px] font-medium text-pulse-text uppercase tracking-wide mb-1">
                  Code Signals (11)
                </p>
                <ul className="text-[12px] text-pulse-muted space-y-0.5">
                  <li>Verbose naming (12%)</li>
                  <li>Formal documentation (15%)</li>
                  <li>High comment density (10%)</li>
                  <li>Generic comments (8%)</li>
                  <li>Template patterns (12%)</li>
                  <li>Excessive error handling (10%)</li>
                  <li>Perfect formatting (8%)</li>
                  <li>Modern-only syntax (5%)</li>
                  <li>No TODOs (5%)</li>
                  <li>Large code dumps (8%)</li>
                  <li>Perfect markdown (7%)</li>
                </ul>
              </div>

              {/* Message signals */}
              <div>
                <p className="text-[11px] font-medium text-pulse-text uppercase tracking-wide mb-1">
                  Message Signals (5)
                </p>
                <ul className="text-[12px] text-pulse-muted space-y-0.5">
                  <li>AI-style phrasing</li>
                  <li>Conventional verbose body</li>
                  <li>Human casual (negative)</li>
                  <li>Paragraph-length messages</li>
                  <li>Explicit AI mention</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Known limitations */}
          <div className="bg-pulse-hover border border-pulse-border rounded-lg p-4" data-testid="limitations-callout">
            <h4 className="text-[12px] font-semibold text-pulse-text uppercase tracking-wide mb-2">
              Known Limitations
            </h4>
            <ul className="text-[12px] text-pulse-muted space-y-1 list-disc list-inside">
              <li>Senior developers with clean coding habits may score higher</li>
              <li>Edited AI-generated code may score lower than raw output</li>
              <li>Markdown-heavy commits (.md files) can skew scores</li>
              <li>Framework scaffolding and boilerplate may register as AI-generated</li>
              <li>This is not a performance review tool — scores measure code style patterns, not quality</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
