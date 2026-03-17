import type {
  AiSmellsWeights,
  AiCommitWeights,
  AiClassificationThresholds,
  AiClassification,
  AiScoreResult,
  SignalResult,
} from "./types";
import { readSettings } from "@/lib/settings";

// ── Default weights ────────────────────────────────────────────

const DEFAULT_WEIGHTS: AiSmellsWeights = {
  verboseNaming: 0.09,
  formalDocumentation: 0.10,
  highCommentDensity: 0.07,
  genericComments: 0.05,
  templatePatterns: 0.09,
  excessiveErrorHandling: 0.07,
  perfectFormatting: 0.06,
  modernOnlySyntax: 0.05,
  noTodos: 0.04,
  largeCodeDumps: 0.05,
  perfectMarkdown: 0.05,
  nullSafety: 0.10,
  guardClauses: 0.10,
  defensiveDefaults: 0.08,
};

const CODE_WEIGHT = 0.85;
const COMMIT_WEIGHT = 0.15;

export const DEFAULT_COMMIT_WEIGHTS: AiCommitWeights = {
  aiStylePhrasing: 0.15,
  conventionalVerboseBody: 0.05,
  humanCasual: 0.20,
  paragraphLength: 0.10,
  explicitAiMention: 0.40,
};

export const DEFAULT_THRESHOLDS: AiClassificationThresholds = {
  humanMax: 0.30,
  mixedMax: 0.50,
  aiAssistedMax: 0.70,
};

// ── Classification ─────────────────────────────────────────────

export function classify(
  score: number,
  thresholds?: Partial<AiClassificationThresholds>,
): AiClassification {
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };
  if (score < t.humanMax) return "Human";
  if (score < t.mixedMax) return "Mixed";
  if (score < t.aiAssistedMax) return "AI-Assisted";
  return "AI-Generated";
}

// ── Code signal detectors ──────────────────────────────────────

const IDENTIFIER_RE = /\b[a-zA-Z_$][a-zA-Z0-9_$]*\b/g;

export function detectVerboseNaming(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.verboseNaming;
  let longCount = 0;
  let totalCount = 0;
  for (const line of lines) {
    const matches = line.match(IDENTIFIER_RE);
    if (!matches) continue;
    for (const m of matches) {
      totalCount++;
      if (m.length > 12) longCount++;
    }
  }
  const ratio = totalCount > 0 ? longCount / totalCount : 0;
  const fired = ratio > 0.15;
  return { signal: "verboseNaming", fired, score: fired ? Math.min(ratio / 0.30, 1) : 0, weight };
}

const FORMAL_DOC_RE = /(@param|@returns|@throws|@example|Args:|Returns:|Raises:|Yields:|>>>|\/\/\/\s*<)/;

export function detectFormalDocumentation(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.formalDocumentation;
  let docLines = 0;
  for (const line of lines) {
    if (FORMAL_DOC_RE.test(line)) docLines++;
  }
  const ratio = lines.length > 0 ? docLines / lines.length : 0;
  const fired = docLines >= 2 && ratio > 0.03;
  return { signal: "formalDocumentation", fired, score: fired ? Math.min(ratio / 0.10, 1) : 0, weight };
}

const COMMENT_RE = /^\s*(\/\/|#|\/\*|\*|<!--)/;

export function detectHighCommentDensity(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.highCommentDensity;
  let commentCount = 0;
  for (const line of lines) {
    if (COMMENT_RE.test(line)) commentCount++;
  }
  const ratio = lines.length > 0 ? commentCount / lines.length : 0;
  const fired = ratio > 0.15;
  return { signal: "highCommentDensity", fired, score: fired ? Math.min(ratio / 0.30, 1) : 0, weight };
}

const GENERIC_COMMENT_RE = /\/\/\s*(set|get|handle|check|update|create|delete|remove|add|initialize|init|return|process|validate|ensure|fetch|load|save|store|call|invoke|execute|perform|do|run)\s+(the\s+)?\w+/i;

export function detectGenericComments(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.genericComments;
  let genericCount = 0;
  let commentCount = 0;
  for (const line of lines) {
    if (COMMENT_RE.test(line)) {
      commentCount++;
      if (GENERIC_COMMENT_RE.test(line)) genericCount++;
    }
  }
  const ratio = commentCount > 0 ? genericCount / commentCount : 0;
  const fired = genericCount >= 2 && ratio > 0.25;
  return { signal: "genericComments", fired, score: fired ? Math.min(ratio / 0.50, 1) : 0, weight };
}

export function detectTemplatePatterns(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.templatePatterns;
  const normalized = lines.map(l =>
    l.replace(/\b[a-zA-Z_$][a-zA-Z0-9_$]*\b/g, "ID")
      .replace(/["'][^"']*["']/g, "STR")
      .replace(/\d+/g, "NUM")
      .trim()
  ).filter(l => l.length > 10);

  const counts = new Map<string, number>();
  for (const n of normalized) {
    counts.set(n, (counts.get(n) ?? 0) + 1);
  }

  let repeatedLines = 0;
  for (const [, count] of counts) {
    if (count >= 3) repeatedLines += count;
  }

  const ratio = normalized.length > 0 ? repeatedLines / normalized.length : 0;
  const fired = repeatedLines >= 6 && ratio > 0.15;
  return { signal: "templatePatterns", fired, score: fired ? Math.min(ratio / 0.30, 1) : 0, weight };
}

const ERROR_HANDLING_RE = /\b(try\s*\{|catch\s*\(|\.catch\(|if\s*\(\s*!?\s*\w+\s*(===?\s*null|===?\s*undefined|!==?\s*null|!==?\s*undefined|\?\?)|throw\s+new\s+)/;

export function detectExcessiveErrorHandling(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.excessiveErrorHandling;
  let errorLines = 0;
  for (const line of lines) {
    if (ERROR_HANDLING_RE.test(line)) errorLines++;
  }
  const ratio = lines.length > 0 ? errorLines / lines.length : 0;
  const fired = errorLines >= 3 && ratio > 0.08;
  return { signal: "excessiveErrorHandling", fired, score: fired ? Math.min(ratio / 0.15, 1) : 0, weight };
}

export function detectPerfectFormatting(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.perfectFormatting;
  if (lines.length < 5) return { signal: "perfectFormatting", fired: false, score: 0, weight };

  const indentSizes: number[] = [];
  for (const line of lines) {
    if (line.trim().length === 0) continue;
    const match = line.match(/^(\s*)/);
    if (match) indentSizes.push(match[1].length);
  }

  if (indentSizes.length < 5) return { signal: "perfectFormatting", fired: false, score: 0, weight };

  const nonZero = indentSizes.filter(s => s > 0);
  if (nonZero.length === 0) return { signal: "perfectFormatting", fired: false, score: 0, weight };

  const gcd = nonZero.reduce((a, b) => {
    while (b) { [a, b] = [b, a % b]; }
    return a;
  });

  const consistent = nonZero.every(s => s % gcd === 0);
  const hasTrailingSpaces = lines.some(l => /\s$/.test(l) && l.trim().length > 0);
  const fired = consistent && !hasTrailingSpaces;
  return { signal: "perfectFormatting", fired, score: fired ? 1 : 0, weight };
}

const MODERN_SYNTAX_RE = /\b(const|let)\s|=>\s*[{(]|\?\.|(\?\?)/;
const LEGACY_SYNTAX_RE = /\bvar\s|\bfunction\s+\w+\s*\(|\.apply\(|\.call\(|typeof\s+\w+\s*===?\s*["']undefined["']/;

export function detectModernOnlySyntax(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.modernOnlySyntax;
  const codeLines = lines.filter(l => l.trim().length > 0 && !COMMENT_RE.test(l));
  if (codeLines.length < 5) return { signal: "modernOnlySyntax", fired: false, score: 0, weight };

  let modernCount = 0;
  let legacyCount = 0;
  for (const line of codeLines) {
    if (MODERN_SYNTAX_RE.test(line)) modernCount++;
    if (LEGACY_SYNTAX_RE.test(line)) legacyCount++;
  }

  const fired = modernCount >= 3 && legacyCount === 0;
  return { signal: "modernOnlySyntax", fired, score: fired ? 1 : 0, weight };
}

const TODO_RE = /\b(TODO|FIXME|HACK|XXX|WORKAROUND)\b/;

export function detectNoTodos(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.noTodos;
  if (lines.length <= 15) return { signal: "noTodos", fired: false, score: 0, weight };

  const hasTodo = lines.some(l => TODO_RE.test(l));
  const fired = !hasTodo;
  return { signal: "noTodos", fired, score: fired ? 1 : 0, weight };
}

export function detectLargeCodeDumps(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.largeCodeDumps;
  const fired = lines.length > 200;
  const score = fired ? Math.min(lines.length / 500, 1) : 0;
  return { signal: "largeCodeDumps", fired, score, weight };
}

const MD_TABLE_RE = /^\s*\|.*\|/;
const MD_HEADER_RE = /^#{1,6}\s+/;
const MD_MERMAID_RE = /```mermaid/;

export function detectPerfectMarkdown(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.perfectMarkdown;
  const mdLines = lines.filter(l =>
    MD_TABLE_RE.test(l) || MD_HEADER_RE.test(l) || MD_MERMAID_RE.test(l)
  );
  if (mdLines.length < 3) return { signal: "perfectMarkdown", fired: false, score: 0, weight };

  const ratio = mdLines.length / lines.length;
  const fired = ratio > 0.10;
  return { signal: "perfectMarkdown", fired, score: fired ? Math.min(ratio / 0.25, 1) : 0, weight };
}

// ── Null-safety / guard / defensive-default detectors ─────────

const NULL_SAFETY_RE = /(\?\.|(\?\?)(?!=)|!==?\s*(null|undefined)|===?\s*(null|undefined)|\btypeof\s+\w+\s*[!=]==?\s*["']undefined["'])/;

export function detectNullSafety(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.nullSafety;
  let nullSafeCount = 0;
  for (const line of lines) {
    if (NULL_SAFETY_RE.test(line)) nullSafeCount++;
  }
  const ratio = lines.length > 0 ? nullSafeCount / lines.length : 0;
  const fired = nullSafeCount >= 2 && ratio > 0.08;
  return { signal: "nullSafety", fired, score: fired ? Math.min(ratio / 0.20, 1) : 0, weight };
}

const GUARD_CLAUSE_RE = /^\s*if\s*\(.*\)\s*\{?\s*(return|throw|continue|break)\b/;

export function detectGuardClauses(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.guardClauses;
  let guardCount = 0;
  for (const line of lines) {
    if (GUARD_CLAUSE_RE.test(line)) guardCount++;
  }
  const ratio = lines.length > 0 ? guardCount / lines.length : 0;
  const fired = guardCount >= 2 && ratio > 0.05;
  return { signal: "guardClauses", fired, score: fired ? Math.min(ratio / 0.15, 1) : 0, weight };
}

const DEFENSIVE_DEFAULT_RE = /(\?\?\s*['"`\d{\[(\w]|\|\|\s*['"`\d{\[(\w]|[=:]\s*\w+\s*\?\s*\w+\s*:\s*['"`\d{\[(\w])/;

export function detectDefensiveDefaults(lines: string[]): SignalResult {
  const weight = DEFAULT_WEIGHTS.defensiveDefaults;
  let defaultCount = 0;
  for (const line of lines) {
    if (DEFENSIVE_DEFAULT_RE.test(line)) defaultCount++;
  }
  const ratio = lines.length > 0 ? defaultCount / lines.length : 0;
  const fired = defaultCount >= 2 && ratio > 0.08;
  return { signal: "defensiveDefaults", fired, score: fired ? Math.min(ratio / 0.20, 1) : 0, weight };
}

// ── Commit message signal detectors ────────────────────────────

const AI_STYLE_RE = /^(\d+[\s:\-]*)?(?:(?:feat|fix|chore|refactor|docs|style|test|ci|build|perf)(?:\([^)]+\))?!?:\s*)?(Add|Implement|Update|Create|Refactor|Enhance|Introduce|Integrate|Configure|Initialize)\s+\w+.*\b(functionality|implementation|feature|module|component|service|handler|utility|helper|integration|configuration|infrastructure)\b/i;

export function detectAiStylePhrasing(message: string, weight?: number): SignalResult {
  const w = weight ?? DEFAULT_COMMIT_WEIGHTS.aiStylePhrasing;
  const firstLine = message.split("\n")[0];
  const fired = AI_STYLE_RE.test(firstLine);
  return { signal: "aiStylePhrasing", fired, score: fired ? w : 0, weight: w };
}

export function detectConventionalVerboseBody(message: string, weight?: number): SignalResult {
  const w = weight ?? DEFAULT_COMMIT_WEIGHTS.conventionalVerboseBody;
  const bodyLines = message.split("\n").slice(1).filter(l => l.trim().length > 0);
  const fired = bodyLines.length >= 3;
  return { signal: "conventionalVerboseBody", fired, score: fired ? w : 0, weight: w };
}

const HUMAN_CASUAL_RE = /\b(wip|typo|oops|lol|wtf|damn|shit|fuck|hack|nit|fixup|squash|tmp|temp)\b|[^\w\s]{2,}/i;

export function detectHumanCasual(message: string, weight?: number): SignalResult {
  const w = weight ?? DEFAULT_COMMIT_WEIGHTS.humanCasual;
  const fired = HUMAN_CASUAL_RE.test(message);
  return { signal: "humanCasual", fired, score: fired ? -w : 0, weight: w };
}

export function detectParagraphLength(message: string, weight?: number): SignalResult {
  const w = weight ?? DEFAULT_COMMIT_WEIGHTS.paragraphLength;
  const fired = message.length > 200;
  return { signal: "paragraphLength", fired, score: fired ? w : 0, weight: w };
}

const EXPLICIT_AI_RE = /\b(copilot|claude|chatgpt|gpt-?4|cursor|ai[- ]generated|ai[- ]assisted|generated\s+by|co-authored-by:.*\b(copilot|claude|chatgpt|cursor|noreply@github\.com)\b)/i;

export function detectExplicitAiMention(message: string, weight?: number): SignalResult {
  const w = weight ?? DEFAULT_COMMIT_WEIGHTS.explicitAiMention;
  const fired = EXPLICIT_AI_RE.test(message);
  return { signal: "explicitAiMention", fired, score: fired ? w : 0, weight: w };
}

// ── Scoring functions ──────────────────────────────────────────

export function scoreCodePatterns(
  lines: string[],
  weights: Partial<AiSmellsWeights> = {},
): { score: number; signals: SignalResult[] } {
  const merged = { ...DEFAULT_WEIGHTS, ...weights };
  const detectors = [
    detectVerboseNaming,
    detectFormalDocumentation,
    detectHighCommentDensity,
    detectGenericComments,
    detectTemplatePatterns,
    detectExcessiveErrorHandling,
    detectPerfectFormatting,
    detectModernOnlySyntax,
    detectNoTodos,
    detectLargeCodeDumps,
    detectPerfectMarkdown,
    detectNullSafety,
    detectGuardClauses,
    detectDefensiveDefaults,
  ];

  const signals = detectors.map(d => {
    const result = d(lines);
    const signalName = result.signal as keyof AiSmellsWeights;
    result.weight = merged[signalName];
    return result;
  });

  let weightedSum = 0;
  let totalWeight = 0;
  for (const s of signals) {
    if (s.fired) {
      weightedSum += s.score * s.weight;
    }
    totalWeight += s.weight;
  }

  let score = totalWeight > 0 ? Math.min(weightedSum / totalWeight, 1) : 0;

  // Signal density bonus: small diffs with multiple signals firing are
  // proportionally more suspicious, but the weighted average dilutes the
  // score because many signals can't fire on small code
  const firedCount = signals.filter(s => s.fired).length;
  if (lines.length < 50 && lines.length > 0 && firedCount >= 3) {
    const density = firedCount / signals.length;
    score = Math.min(score * (1 + density), 1);
  }

  return { score, signals };
}

export function scoreCommitMessage(
  message: string,
  commitWeights?: Partial<AiCommitWeights>,
): { score: number; signals: SignalResult[] } {
  const w = { ...DEFAULT_COMMIT_WEIGHTS, ...commitWeights };

  const signals = [
    detectAiStylePhrasing(message, w.aiStylePhrasing),
    detectConventionalVerboseBody(message, w.conventionalVerboseBody),
    detectHumanCasual(message, w.humanCasual),
    detectParagraphLength(message, w.paragraphLength),
    detectExplicitAiMention(message, w.explicitAiMention),
  ];

  let raw = 0;
  for (const s of signals) {
    raw += s.score;
  }

  const score = Math.max(0, Math.min(1, raw));
  return { score, signals };
}

// ── Public API ─────────────────────────────────────────────────

export function scoreAiLikelihoodSync(
  addedLines: string[],
  commitMessage: string,
  weights?: Partial<AiSmellsWeights>,
  commitWeights?: Partial<AiCommitWeights>,
  thresholds?: Partial<AiClassificationThresholds>,
): AiScoreResult {
  const code = scoreCodePatterns(addedLines, weights ?? {});
  const commit = scoreCommitMessage(commitMessage, commitWeights);
  const combined = CODE_WEIGHT * code.score + COMMIT_WEIGHT * commit.score;

  return {
    combined: Math.round(combined * 100) / 100,
    codeScore: Math.round(code.score * 100) / 100,
    commitScore: Math.round(commit.score * 100) / 100,
    classification: classify(combined, thresholds),
    codeSignals: code.signals,
    commitSignals: commit.signals,
  };
}

export async function scoreAiLikelihood(
  addedLines: string[],
  commitMessage: string,
): Promise<AiScoreResult> {
  const settings = await readSettings();
  const aiSmells = settings.aiSmells;
  return scoreAiLikelihoodSync(
    addedLines,
    commitMessage,
    aiSmells,
    aiSmells?.commitWeights,
    aiSmells?.thresholds,
  );
}

export { DEFAULT_WEIGHTS };
