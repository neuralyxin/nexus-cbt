import type { Bilingual, ExamTarget } from "@/lib/types";
import type { QuestionType } from "@/lib/question-schema";

// Marking schemes and timings live here as data, never in scoring code. Phase 3 reads them.
// DRAFT VALUES: confirm every figure against the current NTA / UPMSP notice before launch,
// and update this file (or its Phase 4 admin editor) each year.

export interface MarkingRule {
  correct: number;
  /** Magnitude deducted for a wrong answer (0 = no negative marking). */
  negative: number;
  /** Multi-correct only: partial credit per correct option chosen, when no wrong option is chosen. */
  partialPerOption?: number;
}

export interface ExamPattern {
  id: ExamTarget;
  label: Bilingual;
  /** Question types this pattern uses, in the order the builder offers them. */
  questionTypes: QuestionType[];
  defaultType: QuestionType | "mixed";
  defaultCount: number;
  presets: number[];
  /** Suggested seconds per question, per type, for the default timer. */
  secondsPerQuestion: Partial<Record<QuestionType, number>>;
  marking: Partial<Record<QuestionType, MarkingRule>>;
  /** Syllabus tag used to filter chapters and to label generated questions. */
  tag: "board" | "jee_main" | "jee_adv" | "neet";
  note: string;
}

export const EXAM_PATTERNS: Record<ExamTarget, ExamPattern> = {
  UP_BOARD: {
    id: "UP_BOARD",
    label: { en: "UP Board", hi: "यूपी बोर्ड" },
    questionTypes: ["mcq_single", "assertion_reason", "numerical", "written"],
    defaultType: "mixed",
    defaultCount: 15,
    presets: [10, 15, 25, 35],
    secondsPerQuestion: { mcq_single: 60, assertion_reason: 75, numerical: 150, written: 360 },
    marking: { mcq_single: { correct: 1, negative: 0 }, assertion_reason: { correct: 1, negative: 0 }, numerical: { correct: 2, negative: 0 } },
    tag: "board",
    note: "Written answers are marked step by step; see each question's marking scheme.",
  },
  JEE_MAIN: {
    id: "JEE_MAIN",
    label: { en: "JEE Main", hi: "जेईई मेन" },
    questionTypes: ["mcq_single", "numerical"],
    defaultType: "mixed",
    defaultCount: 25,
    presets: [10, 25, 50, 75],
    secondsPerQuestion: { mcq_single: 120, numerical: 180 },
    marking: { mcq_single: { correct: 4, negative: 1 }, numerical: { correct: 4, negative: 0 } },
    tag: "jee_main",
    note: "",
  },
  JEE_ADV: {
    id: "JEE_ADV",
    label: { en: "JEE Advanced", hi: "जेईई एडवांस्ड" },
    questionTypes: ["mcq_single", "mcq_multi", "numerical"],
    defaultType: "mixed",
    defaultCount: 18,
    presets: [9, 18, 36, 54],
    secondsPerQuestion: { mcq_single: 150, mcq_multi: 200, numerical: 220 },
    marking: {
      mcq_single: { correct: 3, negative: 1 },
      mcq_multi: { correct: 4, negative: 2, partialPerOption: 1 },
      numerical: { correct: 4, negative: 0 },
    },
    tag: "jee_adv",
    note: "",
  },
  NEET: {
    id: "NEET",
    label: { en: "NEET", hi: "नीट" },
    questionTypes: ["mcq_single"],
    defaultType: "mcq_single",
    defaultCount: 30,
    presets: [15, 30, 45, 90],
    secondsPerQuestion: { mcq_single: 60 },
    marking: { mcq_single: { correct: 4, negative: 1 } },
    tag: "neet",
    note: "",
  },
};

export function suggestedDurationSec(pattern: ExamPattern, types: QuestionType[], count: number): number {
  const pool = types.length > 0 ? types : pattern.questionTypes;
  const avg = pool.reduce((sum, t) => sum + (pattern.secondsPerQuestion[t] ?? 90), 0) / pool.length;
  // Round to whole minutes so the timer reads naturally.
  return Math.max(60, Math.round((avg * count) / 60) * 60);
}
