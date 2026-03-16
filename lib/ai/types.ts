export interface AiSmellsWeights {
  // Code signals (0.65 total weight)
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

export interface AiScoreResult {
  combined: number;
  codeScore: number;
  commitScore: number;
  classification: AiClassification;
  codeSignals: SignalResult[];
  commitSignals: SignalResult[];
}
