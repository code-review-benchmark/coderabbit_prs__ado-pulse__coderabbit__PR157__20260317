export interface AiSmellsWeights {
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
  nullSafety: number;
  guardClauses: number;
  defensiveDefaults: number;
}

export interface SignalResult {
  signal: string;
  fired: boolean;
  score: number;
  weight: number;
  detail?: string;
}

export type AiClassification =
  | "Human"
  | "Mixed"
  | "AI-Assisted"
  | "AI-Generated";

export interface AiCommitWeights {
  aiStylePhrasing: number;
  conventionalVerboseBody: number;
  humanCasual: number;
  paragraphLength: number;
  explicitAiMention: number;
}

export interface AiClassificationThresholds {
  humanMax: number;
  mixedMax: number;
  aiAssistedMax: number;
}

export interface AiScoreResult {
  combined: number;
  codeScore: number;
  commitScore: number;
  classification: AiClassification;
  codeSignals: SignalResult[];
  commitSignals: SignalResult[];
}
