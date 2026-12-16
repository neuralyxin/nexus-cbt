import { z } from "zod";

export const QUESTION_TYPES = ["mcq_single", "mcq_multi", "numerical", "assertion_reason", "written"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

const Bi = z.object({ en: z.string().min(1), hi: z.string().min(1) });
const OptionId = z.enum(["A", "B", "C", "D"]);

export const PyqSchema = z.object({
  exam: z.enum(["NEET", "JEE_MAIN", "JEE_ADV", "UP_BOARD"]),
  year: z.number().int().min(1990).max(2100),
  session: z.string(),
  question_no: z.number().int().min(1),
  /** The official paper or answer-key document this row was typed from. */
  source_document: z.string().min(1).optional(),
  /** Official key exactly as published ("B", "A,C", a number, or "BONUS" / "DROPPED"). */
  official_key: z.string().min(1).optional(),
  /** Withdrawn by the exam body: never served in a test. */
  dropped: z.boolean().default(false),
  /** Awarded to everyone who attempted it, whatever they chose. */
  bonus: z.boolean().default(false),
  /** Where the explanation came from. "ai" is shown to students as "AI explanation". */
  explanation_source: z.enum(["official", "ai"]).nullable().default(null),
  /** Where the Hindi text came from. */
  hi_source: z.enum(["official", "ai", "missing"]).default("official"),
});
export type PyqMeta = z.infer<typeof PyqSchema>;

/**
 * What the model is allowed to return. `id`, `source`, `pyq` and `status` are deliberately absent:
 * the server sets them, so a model can never label its own output as a past-year question.
 */
export const GeneratedQuestionSchema = z
  .object({
    class: z.union([z.literal(11), z.literal(12)]),
    subject: z.enum(["physics", "chemistry", "maths", "biology"]),
    chapter_id: z.string().min(1),
    topic_ids: z.array(z.string()).min(1),
    ncert_ref: z.object({ class: z.union([z.literal(11), z.literal(12)]), chapter: z.number().int(), section: z.string().min(1) }),
    type: z.enum(QUESTION_TYPES),
    difficulty: z.enum(DIFFICULTIES),
    exam_tags: z.array(z.enum(["board", "jee_main", "jee_adv", "neet"])).min(1),
    question: Bi,
    options: z.array(z.object({ id: OptionId, en: z.string().min(1), hi: z.string().min(1) })).optional(),
    answer: z.string().min(1),
    solution: Bi,
    option_rationale: z.record(z.string(), Bi).optional(),
    marking_scheme: z.array(z.object({ step: Bi, marks: z.number().positive() })).optional(),
    concepts: z.array(z.string()).min(1),
  })
  .superRefine((q, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const ids = (q.options ?? []).map((o) => o.id);

    if (q.type === "written") {
      if (q.options?.length) fail("written questions take no options");
      if (!q.marking_scheme?.length) fail("written questions need a marking_scheme");
      return;
    }
    if (q.type === "numerical") {
      if (q.options?.length) fail("numerical questions take no options");
      if (!Number.isFinite(Number(q.answer))) fail("numerical answer must be a number");
      return;
    }
    // MCQ family
    if (ids.length !== 4 || new Set(ids).size !== 4) fail("MCQ needs exactly options A-D");
    const picked = q.answer.split(",").map((s) => s.trim());
    if (!picked.every((p) => ids.includes(p as never))) fail("answer must name existing option ids");
    if (q.type !== "mcq_multi" && picked.length !== 1) fail("single-answer question has several answers");
    if (q.type === "mcq_multi" && picked.length < 2) fail("multi-correct needs at least two correct options");
    if (new Set(picked).size !== picked.length) fail("duplicate ids in answer");
    for (const id of ids) if (!q.option_rationale?.[id]) fail(`missing option_rationale for ${id}`);
  });

export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;

export const GeneratedBatchSchema = z.object({ questions: z.array(GeneratedQuestionSchema).min(1) });

/** Full record as stored and as sent to the server-side grader. Never sent to a student mid-test. */
export const QuestionSchema = z.object({
  id: z.uuid(),
  source: z.enum(["ai_generated", "pyq"]),
  pyq: PyqSchema.nullable(),
  status: z.enum(["unverified", "verified", "flagged"]),
});

/** What a student sees during a test: no answer, solution or rationale. */
export interface PublicQuestion {
  /** Set by the server for past-year questions only; the model never writes it. */
  pyq: { exam: string; year: number; questionNo: number } | null;
  id: string;
  type: QuestionType;
  subject: GeneratedQuestion["subject"];
  chapterId: string;
  difficulty: Difficulty;
  question: { en: string; hi: string };
  options: Array<{ id: string; en: string; hi: string }> | null;
  /** Total marks available, shown for written questions. */
  maxMarks: number | null;
  source: "ai_generated" | "pyq";
}

/** Canonical form of an answer so equal answers compare equal ("c, a" and "A,C"). */
export function normaliseAnswer(type: QuestionType, answer: string): string {
  if (type === "mcq_multi") {
    return answer
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .sort()
      .join(",");
  }
  if (type === "numerical") return String(Number(answer));
  return answer.trim().toUpperCase();
}
