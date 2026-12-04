









export type TosSeverity = "safe" | "warning" | "danger";


export interface TosFlags {

  dataSelling: boolean;

  hardDeletion: boolean;

  tracking: boolean;

  bindingArbitration: boolean;

  unilateralChanges: boolean;

  liabilityLimitation: boolean;
}

export type TosAnalysisMode = "neural" | "basic";

export interface TosCoverage {
  /** Length of the full text received (no truncation). */
  totalChars: number;
  /** Clauses matching the keyword prefilter, before the scoring cap. */
  candidateClauses: number;
  /** Clauses actually scored by the neural model. */
  scoredClauses: number;
  /** True only when the neural model scored every candidate clause. */
  complete: boolean;
}

export interface TosAnalysisResult {

  riskScore: number;
  flags: TosFlags;

  summary: string;

  matchedClauses: string[];

  mode: TosAnalysisMode;

  coverage: TosCoverage;
}

export function emptyTosFlags(): TosFlags {
  return {
    dataSelling: false,
    hardDeletion: false,
    tracking: false,
    bindingArbitration: false,
    unilateralChanges: false,
    liabilityLimitation: false
  };
}