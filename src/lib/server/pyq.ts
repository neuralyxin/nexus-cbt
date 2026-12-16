import { Prisma } from "@prisma/client";
import { z } from "zod";
import { EXAM_PATTERNS } from "@/data/exam-patterns";
import { getChapter } from "@/data/syllabus";
import { glossaryMisses } from "@/lib/glossary-check";
import type { Bilingual, ExamTarget } from "@/lib/types";
import { hashStem, verify } from "./generate";
import { getGlossary } from "./glossary";
import { callLlm, extractJson } from "./llm";
import { db } from "./db";
import { LimitError } from "./usage";

// Past-year questions enter the bank only through this admin path. Nothing here asks a model to write a
// question; models may only translate missing Hindi or explain an official answer, and both are labelled.

const bool = z.preprocess((v) => (typeof v === "string" ? ["1", "true", "yes", "y"].includes(v.trim().toLowerCase()) : v), z.boolean()).default(false);
const optText = z.string().trim().optional().transform((v) => (v ? v : undefined));

export const PyqRowSchema = z.object({
  exam: z.enum(["NEET", "JEE_MAIN", "JEE_ADV", "UP_BOARD"]),
  year: z.coerce.number().int().min(1990).max(2100),
  session: z.string().trim().default(""),
  question_no: z.coerce.number().int().min(1),
  class: z.coerce.number().pipe(z.union([z.literal(11), z.literal(12)])),
  subject: z.enum(["physics", "chemistry", "maths", "biology"]),
  chapter_id: z.string().trim().min(1),
  topic_ids: z.preprocess((v) => (typeof v === "string" ? v.split(/[;,]/).map((s) => s.trim()).filter(Boolean) : v), z.array(z.string()).default([])),
  type: z.enum(["mcq_single", "mcq_multi", "numerical", "assertion_reason"]),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  question_en: z.string().trim().min(5),
  question_hi: optText,
  opt_a_en: optText, opt_a_hi: optText,
  opt_b_en: optText, opt_b_hi: optText,
  opt_c_en: optText, opt_c_hi: optText,
  opt_d_en: optText, opt_d_hi: optText,
  /** The official key exactly as published: "B", "A,C", a number, or the words BONUS / DROPPED. */
  answer: z.string().trim().min(1),
  source_document: z.string().trim().min(3),
  dropped: bool,
  bonus: bool,
  solution_en: optText,
  solution_hi: optText,
});
export type PyqRow = z.infer<typeof PyqRowSchema>;

export interface NormalisedPyq {
  row: PyqRow;
  answer: string;
  officialKey: string;
  dropped: boolean;
  bonus: boolean;
  options: Array<{ id: string; en: string; hi: string }> | null;
  hasAllHindi: boolean;
}

export interface RowReport {
  index: number;
  ok: boolean;
  errors: string[];
  warnings: string[];
  label: string;
}

const LETTERS = ["A", "B", "C", "D"] as const;

/** Checks one raw row against the syllabus and the official-key rules for its type. */
export function normaliseRow(raw: unknown): { value: NormalisedPyq | null; errors: string[]; warnings: string[]; label: string } {
  const parsed = PyqRowSchema.safeParse(raw);
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!parsed.success) {
    const r = raw as Record<string, unknown>;
    return { value: null, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "row"}: ${i.message}`), warnings, label: `${r?.exam ?? "?"} ${r?.year ?? "?"} Q${r?.question_no ?? "?"}` };
  }
  const row = parsed.data;
  const label = `${row.exam} ${row.year}${row.session ? ` ${row.session}` : ""} Q${row.question_no}`;

  const chapter = getChapter(row.chapter_id);
  if (!chapter) errors.push(`chapter_id "${row.chapter_id}" is not in the syllabus`);
  else {
    if (chapter.subject !== row.subject) errors.push(`chapter ${row.chapter_id} is ${chapter.subject}, not ${row.subject}`);
    if (chapter.classLevel !== row.class) errors.push(`chapter ${row.chapter_id} is Class ${chapter.classLevel}, not ${row.class}`);
    for (const t of row.topic_ids) if (!chapter.topics.some((x) => x.id === t)) errors.push(`topic "${t}" is not in chapter ${row.chapter_id}`);
  }

  const word = row.answer.toUpperCase();
  const dropped = row.dropped || word === "DROPPED";
  const bonus = row.bonus || word === "BONUS";
  let answer = "A";
  if (!dropped && !bonus) {
    if (row.type === "numerical") {
      if (!Number.isFinite(Number(row.answer))) errors.push(`answer "${row.answer}" is not a number`);
      answer = String(Number(row.answer));
    } else if (row.type === "mcq_multi") {
      const ids = word.split(/[,\s;]+/).filter(Boolean).sort();
      if (ids.length < 2 || !ids.every((i) => (LETTERS as readonly string[]).includes(i)) || new Set(ids).size !== ids.length) errors.push(`answer "${row.answer}" must be two or more of A-D, e.g. "A,C"`);
      answer = ids.join(",");
    } else {
      if (!/^[ABCD]$/.test(word)) errors.push(`answer "${row.answer}" must be one of A-D`);
      answer = word;
    }
  } else if (row.type === "numerical") answer = "0";
  if (dropped && bonus) errors.push("a question cannot be both dropped and bonus");

  let options: NormalisedPyq["options"] = null;
  let hasAllHindi = Boolean(row.question_hi);
  if (row.type !== "numerical") {
    const en = [row.opt_a_en, row.opt_b_en, row.opt_c_en, row.opt_d_en];
    const hi = [row.opt_a_hi, row.opt_b_hi, row.opt_c_hi, row.opt_d_hi];
    if (en.some((x) => !x)) errors.push("an MCQ needs English text for options A, B, C and D");
    else {
      options = LETTERS.map((id, i) => ({ id, en: en[i] as string, hi: hi[i] ?? "" }));
      hasAllHindi &&= hi.every(Boolean);
    }
  }
  if (!row.question_hi) warnings.push("Hindi is missing: translate it or add it before approving");
  else if (!hasAllHindi) warnings.push("Some Hindi option text is missing");
  if (!row.solution_en) warnings.push("No official solution: an AI explanation can be generated and will be labelled");
  if (dropped) warnings.push("Dropped questions are stored but never served");
  if (bonus) warnings.push("Bonus: full marks to everyone who attempts it");

  return { value: errors.length ? null : { row, answer, officialKey: row.answer, dropped, bonus, options, hasAllHindi }, errors, warnings, label };
}

const numbersIn = (s: string) => (s.match(/\d+(?:\.\d+)?/g) ?? []).sort().join(",");

async function chatJson<T extends z.ZodType>(userId: string, kind: string, system: string, user: string, schema: T, maxTokens: number): Promise<z.infer<T> | null> {
  try {
    const res = await callLlm(userId, kind, { role: "generate", system, user, maxTokens });
    return schema.parse(extractJson(res.text));
  } catch (err) {
    if (err instanceof LimitError) throw err;
    console.warn(`[pyq] ${kind} unusable:`, err instanceof Error ? err.message : err);
    return null;
  }
}

const Bi = z.object({ en: z.string(), hi: z.string() });

/** Fills in missing Hindi. Numbers must survive unchanged, otherwise the translation is thrown away. */
async function translate(userId: string, n: NormalisedPyq): Promise<{ question: string; options: Array<string> | null; solution?: string } | null> {
  const terms = (await getGlossary(n.row.subject)).slice(0, 16).map((g) => `${g.en} = ${g.hi}`).join("; ");
  const input = { question: n.row.question_en, options: n.options?.map((o) => o.en) ?? null, solution: n.row.solution_en ?? null };
  const out = await chatJson(
    userId,
    "pyq_translate",
    `You translate Indian Class 11-12 science exam text from English into NCERT Hindi-medium Hindi. Reply with ONE JSON object: {"question":string,"options":[string,string,string,string]|null,"solution":string|null}. Keep every number, symbol, unit, variable and LaTeX expression ($...$) exactly as written; use Latin digits. Translate faithfully; do not solve, shorten or improve anything. Use these terms where they apply: ${terms}.`,
    `INPUT:\n${JSON.stringify(input)}`,
    z.object({ question: z.string().min(3), options: z.array(z.string()).length(4).nullable(), solution: z.string().nullable() }),
    2500,
  );
  if (!out) return null;
  const pairs: Array<[string, string]> = [[input.question, out.question], ...((input.options ?? []).map((o, i) => [o, out.options?.[i] ?? ""]) as Array<[string, string]>)];
  if (input.solution && out.solution) pairs.push([input.solution, out.solution]);
  if (pairs.some(([a, b]) => !b.trim() || numbersIn(a) !== numbersIn(b))) return null;
  return { question: out.question, options: out.options, solution: out.solution ?? undefined };
}

/** Explains the OFFICIAL answer step by step. The explanation is then re-checked by an independent solve. */
async function explain(userId: string, n: NormalisedPyq, hi: { question: string; options: string[] | null }): Promise<{ solution: Bilingual; check: "agrees" | "disagrees" } | null> {
  const terms = (await getGlossary(n.row.subject)).slice(0, 16).map((g) => `${g.en} = ${g.hi}`).join("; ");
  const input = { question: n.row.question_en, options: n.options?.map((o) => `${o.id}. ${o.en}`) ?? null, officialAnswer: n.answer };
  const out = await chatJson(
    userId,
    "pyq_explain",
    `You explain the working for a past-year exam question whose OFFICIAL answer is given. Reply with ONE JSON object: {"solution":{"en":string,"hi":string}}. Write a short step-by-step working that arrives at the official answer. If your working honestly leads to a DIFFERENT result, say so plainly in the explanation instead of forcing the answer. Mathematics in LaTeX between single $ signs; chemistry with \\ce{}. English and Hindi must say the same thing; use NCERT Hindi-medium terms (${terms}); Latin digits.`,
    `INPUT:\n${JSON.stringify(input)}`,
    z.object({ solution: Bi.extend({ en: z.string().min(10), hi: z.string().min(6) }) }),
    2200,
  );
  if (!out) return null;
  const q = { type: n.row.type, question: { en: n.row.question_en, hi: hi.question }, options: n.options?.map((o) => ({ id: o.id as "A", en: o.en, hi: o.hi })) ?? undefined, answer: n.answer, solution: out.solution } as Parameters<typeof verify>[1];
  const reason = n.bonus || n.dropped ? null : await verify(userId, q);
  return { solution: out.solution, check: reason === null ? "agrees" : "disagrees" };
}

export interface ImportOptions {
  translate: boolean;
  explain: boolean;
}

export interface ImportOutcome extends RowReport {
  id?: string;
  duplicate?: boolean;
  explanationCheck?: "agrees" | "disagrees";
  hindi?: "official" | "ai" | "missing";
}

export async function importRows(rawRows: unknown[], opts: ImportOptions, userId: string): Promise<ImportOutcome[]> {
  const results: ImportOutcome[] = [];
  for (let index = 0; index < rawRows.length; index++) {
    const { value, errors, warnings, label } = normaliseRow(rawRows[index]);
    const base: ImportOutcome = { index, ok: false, errors, warnings: [...warnings], label };
    if (!value) {
      results.push(base);
      continue;
    }
    const row = value.row;
    const meta = await db.question.findMany({ where: { source: "pyq", pyq: { path: ["year"], equals: row.year } }, select: { pyq: true } });
    const exists = meta.some((m) => {
      const p = m.pyq as { exam?: string; session?: string; question_no?: number } | null;
      return p?.exam === row.exam && (p.session ?? "") === row.session && p.question_no === row.question_no;
    });
    if (exists) {
      results.push({ ...base, duplicate: true, errors: ["already imported (same exam, year, session and question number)"] });
      continue;
    }

    let hiQuestion = row.question_hi ?? "";
    let hiOptions: string[] | null = value.options ? value.options.map((o) => o.hi) : null;
    let hiSolution = row.solution_hi ?? "";
    let hindi: ImportOutcome["hindi"] = value.hasAllHindi ? "official" : "missing";

    try {
      if (!value.hasAllHindi && opts.translate) {
        const t = await translate(userId, value);
        if (t) {
          hiQuestion = row.question_hi ?? t.question;
          hiOptions = value.options ? value.options.map((o, i) => o.hi || t.options?.[i] || "") : null;
          hiSolution = hiSolution || t.solution || "";
          hindi = "ai";
          base.warnings = base.warnings.filter((w) => !w.startsWith("Hindi is missing") && !w.startsWith("Some Hindi"));
          base.warnings.push("Hindi was translated by AI: have it reviewed");
          const misses = glossaryMisses(await getGlossary(row.subject), `${row.question_en} ${value.options?.map((o) => o.en).join(" ") ?? ""}`, `${hiQuestion} ${hiOptions?.join(" ") ?? ""}`);
          if (misses.length) base.warnings.push(`Hindi does not use the approved glossary term for: ${misses.join("; ")}`);
        } else base.warnings.push("Automatic translation failed or changed a number, so Hindi is still missing");
      }

      let solution: Bilingual = { en: row.solution_en ?? "", hi: hiSolution };
      let explanationSource: "official" | "ai" | null = row.solution_en ? "official" : null;
      let explanationCheck: ImportOutcome["explanationCheck"];
      if (!row.solution_en && opts.explain) {
        const ex = await explain(userId, value, { question: hiQuestion || row.question_en, options: hiOptions });
        if (ex) {
          solution = ex.solution;
          explanationSource = "ai";
          explanationCheck = ex.check;
          base.warnings = base.warnings.filter((w) => !w.startsWith("No official solution"));
          base.warnings.push(ex.check === "agrees" ? "AI explanation written; an independent solve agrees with the official key" : "AI explanation written, but an independent solve DISAGREES with the official key: check the key and the question text");
        } else base.warnings.push("Could not generate an explanation");
      }
      if (!solution.en) solution = { en: "The official solution was not provided for this question.", hi: "इस प्रश्न का आधिकारिक हल उपलब्ध नहीं कराया गया है।" };
      if (!solution.hi) solution = { ...solution, hi: solution.en };

      const chapter = getChapter(row.chapter_id)!;
      const topic = chapter.topics.find((t) => t.id === row.topic_ids[0]);
      const created = await db.question.create({
        data: {
          source: "pyq",
          pyq: {
            exam: row.exam, year: row.year, session: row.session, question_no: row.question_no,
            source_document: row.source_document, official_key: value.officialKey,
            dropped: value.dropped, bonus: value.bonus, explanation_source: explanationSource, hi_source: hindi,
            ...(explanationCheck ? { explanation_check: explanationCheck } : {}),
          } as never,
          classLevel: row.class, subject: row.subject, chapterId: row.chapter_id, topicIds: row.topic_ids,
          ncertRef: { class: chapter.classLevel, chapter: chapter.num, section: (topic ?? chapter).name.en },
          type: row.type, difficulty: row.difficulty, examTags: [EXAM_PATTERNS[row.exam as ExamTarget].tag],
          question: { en: row.question_en, hi: hiQuestion || row.question_en },
          options: value.options ? value.options.map((o, i) => ({ id: o.id, en: o.en, hi: hiOptions?.[i] || o.en })) : Prisma.DbNull,
          answer: value.answer, solution, optionRationale: Prisma.DbNull, markingScheme: Prisma.DbNull,
          concepts: [row.topic_ids[0] ?? row.chapter_id],
          status: "unverified", contentHash: hashStem(row.question_en, row.type),
        },
      });
      results.push({ ...base, ok: true, id: created.id, hindi, explanationCheck });
    } catch (err) {
      if (err instanceof LimitError) {
        results.push({ ...base, errors: [`stopped: ${err.message}`] });
        break;
      }
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") results.push({ ...base, duplicate: true, errors: ["the same question text is already in the bank"] });
      else {
        console.error("pyq import row failed", err);
        results.push({ ...base, errors: ["unexpected error saving this row"] });
      }
    }
  }
  return results;
}
