import type { Bilingual } from "./types";

export interface EvaluationStep {
  index: number;
  step: Bilingual;
  maxMarks: number;
  awarded: number;
  /** A short quote from the student's answer that earned the marks, or "not found". */
  evidence: string;
  comment: Bilingual | null;
}

export interface EvaluationView {
  status: "transcribed" | "graded";
  transcript: string;
  transcriptSource: "typed" | "photo" | "mixed";
  marks: number | null;
  maxMarks: number;
  steps: EvaluationStep[];
  missing: number[];
  presentation: {
    units: { ok: boolean | null; note: Bilingual };
    finalAnswer: { stated: boolean | null; note: Bilingual };
    /** Only judged when photos were uploaded; typed answers cannot show a diagram. */
    diagram: { ok: boolean | null; note: Bilingual };
    highlighted: { ok: boolean | null; note: Bilingual };
  } | null;
  feedback: Bilingual | null;
  confidence: "low" | "medium" | "high" | null;
  recheck: "none" | "requested" | "resolved";
  gradesLeft: number;
}
