import { createHash } from "node:crypto";
import { Prisma, type Question as QuestionRow } from "@prisma/client";
import { z } from "zod";
import { EXAM_PATTERNS, suggestedDurationSec } from "@/data/exam-patterns";
import { getChapter, type SyllabusChapter } from "@/data/syllabus";
import { GeneratedQuestionSchema, normaliseAnswer, type Difficulty, type GeneratedQuestion, type PublicQuestion, type QuestionType } from "@/lib/question-schema";
import type { GenerateEvent, TestConfig } from "@/lib/test-config";
import { eligiblePyq } from "@/lib/pyq-eligibility";
import { db } from "./db";
import { callLlm, extractJson, LlmError } from "./llm";
import { generationSystemPrompt, generationUserPrompt, verifySystemPrompt, verifyUserPrompt } from "./prompts";
import { closeEnough, evaluate } from "./safe-math";
import { getGlossary } from "./glossary";
import { LimitError } from "./usage";

// Small batches keep each request inside a free-tier token-per-minute budget and limit the cost of a rejected reply.
const BATCH_SIZE = 2;
const MAX_ROUNDS = 3;
const VERIFY_PARALLEL = 4;
const NEAR_DUPLICATE = 0.8;

/** Default mix when difficulty is "adaptive". Phase 3 replaces this with the student's history. */
const ADAPTIVE_MIX: Difficulty[] = ["easy", "easy", "easy", "medium", "medium", "medium", "medium", "medium", "hard", "hard"];

interface Slot {
  chapter: SyllabusChapter;
  topicIds: string[];
  type: QuestionType;
  difficulty: Difficulty;
}

/** Returns a human-readable problem with the config, or null when it is coherent. */
export function validateConfig(c: TestConfig): string | null {
  const pattern = EXAM_PATTERNS[c.pattern];
  if (c.subject === "maths" && c.stream !== "PCM") return "Mathematics is only part of the PCM stream.";
  if (c.subject === "biology" && c.stream !== "PCB") return "Biology is only part of the PCB stream.";
  for (const t of c.types) if (!pattern.questionTypes.includes(t)) return `${pattern.label.en} does not use ${t} questions.`;
  for (const s of c.selection) {
    const ch = getChapter(s.chapterId);
    if (!ch || ch.retired || !ch.tags.includes(pattern.tag)) return `Unknown chapter ${s.chapterId}.`;
    if (ch.subject !== c.subject) return `${ch.name.en} is not a ${c.subject} chapter.`;
    if (!c.classes.includes(ch.classLevel)) return `${ch.name.en} is outside the selected classes.`;
    for (const tid of s.topicIds ?? []) if (!ch.topics.some((t) => !t.retired && t.id === tid)) return `Unknown topic ${tid}.`;
  }
  if (c.source === "pyq" && c.types.includes("written")) return "Past-year questions are objective only.";
  return null;
}

function planSlots(c: TestConfig): Slot[] {
  const chapters = c.selection.map((s) => ({ chapter: getChapter(s.chapterId) as SyllabusChapter, topicIds: s.topicIds ?? [] }));
  return Array.from({ length: c.count }, (_, i) => {
    const target = chapters[i % chapters.length] as (typeof chapters)[number];
    const difficulty: Difficulty = c.difficulty === "adaptive" ? (ADAPTIVE_MIX[i % ADAPTIVE_MIX.length] as Difficulty) : c.difficulty;
    return { chapter: target.chapter, topicIds: target.topicIds, type: c.types[i % c.types.length] as QuestionType, difficulty };
  });
}

const normaliseStem = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const hashStem = (en: string, type: string) => createHash("sha1").update(`${type}|${normaliseStem(en)}`).digest("hex");

function jaccard(a: string, b: string): number {
  const A = new Set(normaliseStem(a).split(" "));
  const B = new Set(normaliseStem(b).split(" "));
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter || 1);
}

/** Server-side only: why a generated question was thrown away. Reasons only, never question text or keys. */
function reject(type: string, reason: string): void {
  console.warn(`[generate] rejected ${type}: ${reason}`);
}

function summariseIssues(err: z.ZodError): string {
  return err.issues.slice(0, 3).map((i) => `${i.path.join(".") || "(root)"} ${i.message}`).join("; ");
}

const numbersIn = (s: string) => (s.match(/\d+(?:\.\d+)?/g) ?? []).sort().join(",");

export function toPublic(row: Pick<QuestionRow, "id" | "type" | "subject" | "chapterId" | "difficulty" | "question" | "options" | "markingScheme" | "source" | "pyq">): PublicQuestion {
  const scheme = (row.markingScheme ?? null) as Array<{ marks: number }> | null;
  const meta = row.source === "pyq" ? (row.pyq as { exam?: string; year?: number; question_no?: number } | null) : null;
  return {
    id: row.id,
    type: row.type,
    subject: row.subject as PublicQuestion["subject"],
    chapterId: row.chapterId,
    difficulty: row.difficulty,
    question: row.question as PublicQuestion["question"],
    options: row.options ? (row.options as Array<{ id: string; en: string; hi: string }>) : null,
    maxMarks: scheme ? scheme.reduce((s, m) => s + m.marks, 0) : null,
    source: row.source,
    pyq: meta?.exam ? { exam: meta.exam, year: meta.year ?? 0, questionNo: meta.question_no ?? 0 } : null,
  };
}

const SolverSchema = z.object({
  /** The solver's own working; asked for first so it actually computes. Not used in the decision. */
  working: z.string().optional(),
  answer: z.string().default(""),
  expression: z.string().optional(),
  defensible: z.array(z.string()).optional(),
  ambiguous: z.boolean().default(false),
  solutionCorrect: z.boolean().optional(),
});

/** Independent solve without the key. Returns null when the question passes, otherwise the reason it failed. */
export async function verify(userId: string, q: Pick<GeneratedQuestion, "type" | "question" | "options" | "answer" | "solution">): Promise<string | null> {
  let solved;
  let raw = "";
  try {
    const res = await callLlm(userId, "verify", { role: "verify", system: verifySystemPrompt(), user: verifyUserPrompt(q), maxTokens: 1800 });
    raw = res.text;
    solved = SolverSchema.parse(extractJson(res.text));
  } catch (err) {
    if (err instanceof LimitError) throw err;
    const why = err instanceof z.ZodError ? summariseIssues(err) : err instanceof Error ? err.message : "unknown error";
    // Reason and a short snippet stay in the server log; a student only ever sees the generic notice.
    return `solver reply unusable (${why}) reply="${raw.replace(/\s+/g, " ").slice(0, 140)}"`;
  }
  if (solved.ambiguous) return "solver found it ambiguous";
  if (q.type !== "numerical" && q.type !== "written" && solved.answer.trim().toUpperCase() === "NONE") return "no option matches the solver's result";

  if (q.type === "written") return solved.solutionCorrect === true ? null : "model solution judged incorrect";

  if (q.type === "numerical") {
    const key = Number(q.answer);
    const theirs = Number(solved.answer);
    if (!Number.isFinite(theirs) || !closeEnough(key, theirs)) return "numerical answers differ";
    // Recompute in code from the solver's arithmetic expression, where it gave one we can evaluate.
    const recomputed = solved.expression ? evaluate(solved.expression) : null;
    if (recomputed !== null && !closeEnough(key, recomputed)) return "recomputed value differs from key";
    return null;
  }

  if (normaliseAnswer(q.type, solved.answer) !== normaliseAnswer(q.type, q.answer)) return "answers differ";
  if (solved.defensible && normaliseAnswer(q.type, solved.defensible.join(",")) !== normaliseAnswer(q.type, q.answer)) return "more than one defensible answer";
  return null;
}

/** A solution that corrects itself mid-way ("wait, recompute") means the key was never settled. */
const SELF_CORRECTION = /\b(wait|recompute|re-compute|recalculate|none of the options|oops|miscalculat\w*|calculation error|let me (re)?check|on second thought)\b/i;

/** Cheap structural checks before spending a verification call. */
function precheck(q: GeneratedQuestion, slot: Slot): string | null {
  if (q.type !== slot.type) return "wrong question type";
  if (SELF_CORRECTION.test(q.solution.en) || SELF_CORRECTION.test(q.solution.hi)) return "solution shows self-correction";
  if (numbersIn(q.question.en) !== numbersIn(q.question.hi)) return "numbers differ between English and Hindi";
  if (q.options) for (const o of q.options) if (numbersIn(o.en) !== numbersIn(o.hi)) return "option numbers differ between languages";
  return null;
}

async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i] as T);
      }
    }),
  );
  return out;
}

export async function* runGeneration(userId: string, config: TestConfig): AsyncGenerator<GenerateEvent> {
  const pattern = EXAM_PATTERNS[config.pattern];
  const durationSec = config.timer.enabled ? (config.timer.durationSec ?? suggestedDurationSec(pattern, config.types, config.count)) : null;

  const test = await db.test.create({ data: { userId, config, pattern: config.pattern, durationSec } });
  const attempt = await db.attempt.create({ data: { testId: test.id, userId } });
  yield { type: "start", testId: test.id, attemptId: attempt.id, total: config.count };

  let position = 0;
  const used = new Set<string>();
  const add = async function* (row: QuestionRow): AsyncGenerator<GenerateEvent> {
    await db.testQuestion.create({ data: { testId: test.id, questionId: row.id, position } });
    used.add(row.id);
    yield { type: "question", position, question: toPublic(row) };
    position++;
    yield { type: "progress", stage: "generating", ready: position, total: config.count };
  };

  // 1. Verified bank first, skipping anything this student has already been given.
  yield { type: "progress", stage: "bank", ready: 0, total: config.count };
  const seen = await db.testQuestion.findMany({ where: { test: { userId } }, select: { questionId: true } });
  const seenIds = new Set(seen.map((s) => s.questionId));
  const sourceFilter = config.source === "pyq" ? ["pyq" as const] : config.source === "ai" ? ["ai_generated" as const] : (["ai_generated", "pyq"] as const);
  const candidates = await db.question.findMany({
    where: { status: "verified", chapterId: { in: config.selection.map((s) => s.chapterId) }, type: { in: config.types }, source: { in: [...sourceFilter] }, OR: [{ source: "ai_generated" }, { pyq: { path: ["exam"], equals: config.pattern } }] },
    orderBy: { createdAt: "desc" },
    take: 600,
  });
  // Withdrawn ("dropped") past-year questions are never served.
  const pool = candidates.filter((c) => !seenIds.has(c.id) && eligiblePyq(c.source, c.pyq, config.pattern)).sort(() => Math.random() - 0.5);

  const slots = planSlots(config);
  const open: Slot[] = [];
  for (const slot of slots) {
    const idx = pool.findIndex(
      (c) => c.chapterId === slot.chapter.id && c.type === slot.type && c.difficulty === slot.difficulty && !used.has(c.id) && (slot.topicIds.length === 0 || c.topicIds.some((t) => slot.topicIds.includes(t))),
    );
    const hit = idx >= 0 ? pool.splice(idx, 1)[0] : undefined;
    if (hit) yield* add(hit);
    else open.push(slot);
  }

  if (config.source === "pyq") {
    if (open.length > 0) yield { type: "notice", code: "pyq_empty", message: "Not enough past-year questions are in the bank for this selection. Past-year questions are added by admins from official papers." };
    yield { type: "complete", testId: test.id, attemptId: attempt.id, ready: position, total: position };
    return;
  }

  // 2. Generate only the shortfall, verify each question, retry what fails.
  const stems = new Map<string, string[]>();
  const stemsFor = async (chapterId: string) => {
    if (!stems.has(chapterId)) {
      const rows = await db.question.findMany({ where: { chapterId }, select: { question: true }, take: 300, orderBy: { createdAt: "desc" } });
      stems.set(chapterId, rows.map((r) => (r.question as { en: string }).en));
    }
    return stems.get(chapterId) as string[];
  };

  let outstanding = open;
  let notified = false;
  for (let round = 0; round < MAX_ROUNDS && outstanding.length > 0; round++) {
    const groups = new Map<string, Slot[]>();
    for (const s of outstanding) {
      const key = `${s.chapter.id}|${s.type}|${s.difficulty}|${s.topicIds.join(",")}`;
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    const batches: Slot[][] = [];
    for (const g of groups.values()) for (let i = 0; i < g.length; i += BATCH_SIZE) batches.push(g.slice(i, i + BATCH_SIZE));

    const failed: Slot[] = [];
    for (const batch of batches) {
      const first = batch[0] as Slot;
      yield { type: "progress", stage: "generating", ready: position, total: config.count };

      let raw: unknown[] = [];
      try {
        const res = await callLlm(userId, "generate", {
          role: "generate",
          system: generationSystemPrompt(),
          user: generationUserPrompt({ glossary: await getGlossary(first.chapter.subject), chapter: first.chapter, topicIds: first.topicIds, pattern: config.pattern, type: first.type, difficulty: first.difficulty, count: batch.length, seed: Date.now() % 100_000 }),
          maxTokens: 900 * batch.length + 700,
        });
        const parsed = z.object({ questions: z.array(z.unknown()) }).parse(extractJson(res.text));
        raw = parsed.questions;
      } catch (err) {
        if (err instanceof LimitError) {
          yield { type: "error", code: err.code, message: err.message, retryAfterSec: err.retryAfterSec };
          yield { type: "complete", testId: test.id, attemptId: attempt.id, ready: position, total: position };
          return;
        }
        if (!(err instanceof LlmError || err instanceof z.ZodError)) throw err;
        reject("batch", err instanceof z.ZodError ? `reply shape: ${summariseIssues(err)}` : err.message);
        failed.push(...batch);
        continue;
      }

      // Validate shape, then scope and duplicates, before paying for verification.
      const existing = await stemsFor(first.chapter.id);
      const accepted: Array<{ q: GeneratedQuestion; slot: Slot }> = [];
      raw.slice(0, batch.length).forEach((item, i) => {
        const slot = batch[i] as Slot;
        const parsed = GeneratedQuestionSchema.safeParse(item);
        if (!parsed.success) {
          reject(slot.type, `schema: ${summariseIssues(parsed.error)}`);
          return void failed.push(slot);
        }
        const reason = precheck(parsed.data, slot);
        const dup = existing.some((s) => jaccard(s, parsed.data.question.en) >= NEAR_DUPLICATE);
        if (reason || dup) {
          reject(slot.type, reason ?? "near-duplicate of an existing question");
          return void failed.push(slot);
        }
        existing.push(parsed.data.question.en);
        accepted.push({ q: parsed.data, slot });
      });
      for (let i = raw.length; i < batch.length; i++) failed.push(batch[i] as Slot);

      yield { type: "progress", stage: "verifying", ready: position, total: config.count };
      let verdicts: Array<string | null>;
      try {
        verdicts = await mapLimited(accepted, VERIFY_PARALLEL, ({ q }) => verify(userId, q));
      } catch (err) {
        if (err instanceof LimitError) {
          yield { type: "error", code: err.code, message: err.message, retryAfterSec: err.retryAfterSec };
          yield { type: "complete", testId: test.id, attemptId: attempt.id, ready: position, total: position };
          return;
        }
        throw err;
      }

      for (let i = 0; i < accepted.length; i++) {
        const { q, slot } = accepted[i] as (typeof accepted)[number];
        if (verdicts[i] !== null) {
          reject(slot.type, `verification: ${verdicts[i]}`);
          failed.push(slot);
          continue;
        }
        try {
          // The server, not the model, decides provenance, scope and status.
          const validTopics = q.topic_ids.filter((t) => slot.chapter.topics.some((x) => x.id === t));
          const row = await db.question.create({
            data: {
              source: "ai_generated",
              pyq: Prisma.DbNull,
              classLevel: slot.chapter.classLevel,
              subject: slot.chapter.subject,
              chapterId: slot.chapter.id,
              topicIds: validTopics.length ? validTopics : slot.topicIds,
              ncertRef: { class: slot.chapter.classLevel, chapter: slot.chapter.num, section: q.ncert_ref.section },
              type: q.type,
              difficulty: slot.difficulty,
              examTags: slot.chapter.tags,
              question: q.question,
              options: q.options ?? Prisma.DbNull,
              answer: normaliseAnswer(q.type, q.answer),
              solution: q.solution,
              optionRationale: q.option_rationale ?? Prisma.DbNull,
              markingScheme: q.marking_scheme ?? Prisma.DbNull,
              concepts: q.concepts,
              status: "unverified",
              contentHash: hashStem(q.question.en, q.type),
            },
          });
          yield* add(row);
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") failed.push(slot);
          else throw err;
        }
      }
    }
    outstanding = failed;
    if (outstanding.length > 0 && round < MAX_ROUNDS - 1 && !notified) {
      notified = true;
      yield { type: "notice", code: "regenerated", message: "Some questions didn't pass our accuracy check, so we're replacing them." };
    }
  }

  if (position < config.count) {
    yield { type: "notice", code: "short", message: `We could verify ${position} of ${config.count} questions. You can start with these or try again.` };
  }
  yield { type: "complete", testId: test.id, attemptId: attempt.id, ready: position, total: position };
}
