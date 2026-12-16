import type { AttemptResult } from "@/lib/scoring";
import type { EvaluationView } from "@/lib/evaluation-types";
import type { PyqMeta } from "@/lib/question-schema";
import type { Bilingual } from "@/lib/types";

export interface ReviewItem {
  position: number;
  questionId: string;
  type: "mcq_single" | "mcq_multi" | "numerical" | "assertion_reason" | "written";
  subject: "physics" | "chemistry" | "maths" | "biology";
  chapterId: string;
  topicIds: string[];
  difficulty: string;
  question: Bilingual;
  options: Array<{ id: string; en: string; hi: string }> | null;
  answer: string;
  solution: Bilingual;
  optionRationale: Record<string, Bilingual> | null;
  markingScheme: Array<{ step: Bilingual; marks: number }> | null;
  concepts: string[];
  ncertRef: { class: number; chapter: number; section: string };
  response: { kind: "options"; ids: string[] } | { kind: "number"; value: string } | { kind: "written"; text: string; photoIds: string[] } | null;
  mistakeType: string | null;
  outcome: "correct" | "incorrect" | "partial" | "skipped" | "pending";
  marks: number;
  maxMarks: number;
  timeSpentSec: number;
  targetSec: number;
  fastWrong: boolean;
  marked: boolean;
  reported: boolean;
  pyq: PyqMeta | null;
  evaluation: EvaluationView | null;
}

export interface ResultsPayload {
  attempt: { id: string; pattern: string; patternLabel?: Bilingual; startedAt: number | null; submittedAt: number | null; durationSec: number | null; config: { subject?: string; count?: number } };
  result: AttemptResult;
  review: ReviewItem[];
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

export const MISTAKE_TYPES = ["conceptual", "calculation", "misread", "time", "skipped"] as const;
