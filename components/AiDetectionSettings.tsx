"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { CollapsibleSection } from "./CollapsibleSection";

interface AiDetectionConfig {
  // Code signal weights
  verboseNaming: number;
  formalDocumentation: number;
  highCommentDensity: number;
  genericComments: number;
  templatePatterns: number;
  excessiveErrorHandling: number;
  perfectFormatting: number;
  modernOnlySyntax: number;
  noTodos: number;
  largeCodeDumps: number;
  perfectMarkdown: number;
  // Commit weights
  commitWeights: {
    aiStylePhrasing: number;
    conventionalVerboseBody: number;
    humanCasual: number;
    paragraphLength: number;
    explicitAiMention: number;
  };
  // Thresholds
  thresholds: {
    humanMax: number;
    mixedMax: number;
    aiAssistedMax: number;
  };
  activeRepoThreshold: number;
}

const CODE_SIGNAL_LABELS: Record<string, string> = {
  verboseNaming: "Verbose Naming",
  formalDocumentation: "Formal Documentation",
  highCommentDensity: "High Comment Density",
  genericComments: "Generic Comments",
  templatePatterns: "Template Patterns",
  excessiveErrorHandling: "Excessive Error Handling",
  perfectFormatting: "Perfect Formatting",
  modernOnlySyntax: "Modern-Only Syntax",
  noTodos: "No TODOs",
  largeCodeDumps: "Large Code Dumps",
  perfectMarkdown: "Perfect Markdown",
};

const COMMIT_WEIGHT_LABELS: Record<string, string> = {
  aiStylePhrasing: "AI-Style Phrasing",
  conventionalVerboseBody: "Verbose Body",
  humanCasual: "Human Casual (negative)",
  paragraphLength: "Paragraph Length",
  explicitAiMention: "Explicit AI Mention",
};

const CODE_SIGNAL_KEYS = Object.keys(CODE_SIGNAL_LABELS);
const COMMIT_WEIGHT_KEYS = Object.keys(COMMIT_WEIGHT_LABELS);

export function AiDetectionSettings() {
  const [form, setForm] = useState<AiDetectionConfig | null>(null);
  const [saved, setSaved] = useState<AiDetectionConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout>>(null);

  const dirty = form !== null && saved !== null && JSON.stringify(form) !== JSON.stringify(saved);

  useEffect(() => {
    fetch("/api/settings/ai-detection")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load settings");
        return res.json();
      })
      .then((data: AiDetectionConfig) => {
        setForm(data);
        setSaved(data);
      })
      .catch(() => {
        setSaveError("Failed to load settings. Using defaults.");
        // Fall back to GET defaults (read-only, no write)
        fetch("/api/settings/ai-detection")
          .then((r) => {
            if (!r.ok) throw new Error("Defaults fetch failed");
            return r.json();
          })
          .then((defaults: AiDetectionConfig) => {
            if (defaults.commitWeights && defaults.thresholds) {
              setForm(defaults);
              setSaved(defaults);
            }
          })
          .catch(() => {
            setSaveError("Unable to load settings or defaults. Please refresh.");
          });
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/settings/ai-detection", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!res.ok) {
        const err = await res.json();
        setSaveError(err.error || "Failed to save.");
        return;
      }

      const data = await res.json();
      setSaved(data);
      setForm(data);
      setSavedFeedback(true);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setSavedFeedback(false), 2000);
    } catch {
      setSaveError("Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = useCallback(async () => {
    setSaveError(null);
    try {
      const res = await fetch("/api/settings/ai-detection", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error("Failed to reset");
      const data: AiDetectionConfig = await res.json();
      setForm(data);
      setSaved(data);
      setSavedFeedback(true);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setSavedFeedback(false), 2000);
    } catch {
      setSaveError("Failed to reset. Please try again.");
    }
  }, []);

  const updateCodeWeight = (key: string, value: number) => {
    if (!Number.isFinite(value)) return;
    setForm((prev) => prev ? { ...prev, [key]: value } : prev);
  };

  const updateCommitWeight = (key: string, value: number) => {
    if (!Number.isFinite(value)) return;
    setForm((prev) =>
      prev ? { ...prev, commitWeights: { ...prev.commitWeights, [key]: value } } : prev
    );
  };

  const updateThreshold = (key: string, value: number) => {
    if (!Number.isFinite(value)) return;
    setForm((prev) =>
      prev ? { ...prev, thresholds: { ...prev.thresholds, [key]: value } } : prev
    );
  };

  return (
    <CollapsibleSection
      id="ai-detection"
      title="AI Detection"
      description="Configure signal weights and classification thresholds for AI code detection."
      defaultExpanded={false}
      headerActions={
        <div className="flex items-center gap-3 shrink-0">
          {saveError && (
            <span className="text-[11px] text-red-600 font-medium">{saveError}</span>
          )}
          {dirty && !saveError && (
            <span className="text-[11px] text-amber-600 font-medium">Unsaved changes</span>
          )}
          {savedFeedback && (
            <span className="text-[11px] text-emerald-600 font-medium">Saved</span>
          )}
          <button
            onClick={handleReset}
            disabled={loading || saving || form === null}
            className="px-3 py-1.5 text-[12px] font-medium text-pulse-text bg-pulse-bg border border-pulse-border rounded-md hover:bg-pulse-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Reset to Defaults
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !dirty}
            className="px-3 py-1.5 text-[12px] font-medium bg-pulse-accent text-white rounded-md hover:bg-pulse-accent-hover transition-colors disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      }
    >
      {loading || !form ? (
        <div className="px-5 py-8">
          <div className="animate-pulse h-4 bg-pulse-bg rounded w-48" />
        </div>
      ) : (
        <div className="px-5 py-4 space-y-6">
          {/* Code Signal Weights */}
          <div>
            <h4 className="text-[13px] font-medium text-pulse-text">Code Signal Weights</h4>
            <p className="text-[11px] text-pulse-muted mt-0.5 mb-3">
              How much each code pattern contributes to the AI likelihood score (0.00 - 0.50).
            </p>
            <div className="grid gap-3">
              {CODE_SIGNAL_KEYS.map((key) => (
                <div key={key} className="flex items-center gap-3">
                  <label htmlFor={`ai-code-${key}`} className="text-[12px] text-pulse-muted w-48 shrink-0">
                    {CODE_SIGNAL_LABELS[key]}
                  </label>
                  <input
                    id={`ai-code-${key}`}
                    type="range"
                    min="0"
                    max="0.50"
                    step="0.01"
                    value={form[key as keyof AiDetectionConfig] as number}
                    onChange={(e) => updateCodeWeight(key, parseFloat(e.target.value))}
                    className="flex-1 accent-pulse-accent"
                  />
                  <span className="text-[12px] text-pulse-text w-12 text-right font-mono">
                    {(form[key as keyof AiDetectionConfig] as number).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Commit Message Weights */}
          <div>
            <h4 className="text-[13px] font-medium text-pulse-text">Commit Message Weights</h4>
            <p className="text-[11px] text-pulse-muted mt-0.5 mb-3">
              How much each commit message signal contributes to the score (0.00 - 0.50).
            </p>
            <div className="grid gap-3">
              {COMMIT_WEIGHT_KEYS.map((key) => (
                <div key={key} className="flex items-center gap-3">
                  <label htmlFor={`ai-commit-${key}`} className="text-[12px] text-pulse-muted w-48 shrink-0">
                    {COMMIT_WEIGHT_LABELS[key]}
                  </label>
                  <input
                    id={`ai-commit-${key}`}
                    type="range"
                    min="0"
                    max="0.50"
                    step="0.01"
                    value={form.commitWeights[key as keyof typeof form.commitWeights]}
                    onChange={(e) => updateCommitWeight(key, parseFloat(e.target.value))}
                    className="flex-1 accent-pulse-accent"
                  />
                  <span className="text-[12px] text-pulse-text w-12 text-right font-mono">
                    {form.commitWeights[key as keyof typeof form.commitWeights].toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Classification Thresholds */}
          <div>
            <h4 className="text-[13px] font-medium text-pulse-text">Classification Thresholds</h4>
            <p className="text-[11px] text-pulse-muted mt-0.5 mb-3">
              Score boundaries for classification labels. Must be in ascending order.
            </p>
            <div className="grid gap-3">
              <div className="flex items-center gap-3">
                <label htmlFor="ai-threshold-humanMax" className="text-[12px] text-pulse-muted w-48 shrink-0">
                  Human Max (below = Human)
                </label>
                <input
                  id="ai-threshold-humanMax"
                  type="number"
                  min="0"
                  max="1"
                  step="0.01"
                  value={form.thresholds.humanMax}
                  onChange={(e) => updateThreshold("humanMax", parseFloat(e.target.value))}
                  className="w-24 text-[13px] bg-pulse-bg border border-pulse-border rounded-md px-3 py-1.5 text-pulse-text font-mono"
                />
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="ai-threshold-mixedMax" className="text-[12px] text-pulse-muted w-48 shrink-0">
                  Mixed Max (below = Mixed)
                </label>
                <input
                  id="ai-threshold-mixedMax"
                  type="number"
                  min="0"
                  max="1"
                  step="0.01"
                  value={form.thresholds.mixedMax}
                  onChange={(e) => updateThreshold("mixedMax", parseFloat(e.target.value))}
                  className="w-24 text-[13px] bg-pulse-bg border border-pulse-border rounded-md px-3 py-1.5 text-pulse-text font-mono"
                />
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="ai-threshold-aiAssistedMax" className="text-[12px] text-pulse-muted w-48 shrink-0">
                  AI-Assisted Max (below = AI-Assisted)
                </label>
                <input
                  id="ai-threshold-aiAssistedMax"
                  type="number"
                  min="0"
                  max="1"
                  step="0.01"
                  value={form.thresholds.aiAssistedMax}
                  onChange={(e) => updateThreshold("aiAssistedMax", parseFloat(e.target.value))}
                  className="w-24 text-[13px] bg-pulse-bg border border-pulse-border rounded-md px-3 py-1.5 text-pulse-text font-mono"
                />
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="ai-threshold-activeRepo" className="text-[12px] text-pulse-muted w-48 shrink-0">
                  Active Repo Threshold (min PRs)
                </label>
                <input
                  id="ai-threshold-activeRepo"
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  value={form.activeRepoThreshold}
                  onChange={(e) =>
                    setForm((prev) =>
                      prev ? { ...prev, activeRepoThreshold: parseInt(e.target.value, 10) || 1 } : prev
                    )
                  }
                  className="w-24 text-[13px] bg-pulse-bg border border-pulse-border rounded-md px-3 py-1.5 text-pulse-text font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </CollapsibleSection>
  );
}
