import { Prisma, type Attempt } from "@prisma/client";
import { EXAM_PATTERNS } from "@/data/exam-patterns";
import { applyEvaluations, scoreAttempt, type AttemptResult, type ScoreInput, type StoredResponse } from "@/lib/scoring";
import type { ExamTarget } from "@/lib/types";
import { finalizeIfExpired } from "./attempt-clock";
import { db } from "./db";

/** Everything needed to score or review one attempt, with the key-bearing question rows. */
export async function loadAttempt(attemptId: string, userId: string) {
  return db.attempt.findFirst({
    where: { id: attemptId, userId },
    include: {
      answers: true,
      test: { include: { questions: { orderBy: { position: "asc" }, include: { question: true } } } },
    },
  });
}

export type LoadedAttempt = NonNullable<Awaited<ReturnType<typeof loadAttempt>>>;

function toScoreInput(a: LoadedAttempt): ScoreInput {
  const pattern = EXAM_PATTERNS[a.test.pattern as ExamTarget];
  const answers: ScoreInput["answers"] = {};
  for (const ans of a.answers) {
    answers[ans.questionId] = {
      response: (ans.response ?? null) as StoredResponse,
      marked: ans.state === "marked" || ans.state === "answered_marked",
      timeSpentSec: ans.timeSpentSec,
    };
  }
  return {
    pattern: a.test.pattern,
    marking: pattern.marking,
    secondsPerQuestion: pattern.secondsPerQuestion,
    answers,
    questions: a.test.questions.map((tq) => ({
      id: tq.question.id,
      type: tq.question.type,
      subject: tq.question.subject,
      chapterId: tq.question.chapterId,
      topicIds: tq.question.topicIds,
      answer: tq.question.answer,
      bonus: (tq.question.pyq as { bonus?: boolean } | null)?.bonus === true,
    })),
  };
}

/**
 * Returns the stored result, scoring and saving it on first read. Safe to call repeatedly and from several
 * places (submit, the results page, an expired attempt being closed by the clock).
 */
export async function ensureResult(a: LoadedAttempt): Promise<AttemptResult | null> {
  if (a.status !== "submitted") return null;
  if (a.result) return a.result as unknown as AttemptResult;
  const result = scoreAttempt(toScoreInput(a));
  // Only the first writer wins, so a result never changes after it is shown to the student.
  await db.attempt.updateMany({ where: { id: a.id, result: { equals: Prisma.DbNull } }, data: { result: result as unknown as Prisma.InputJsonValue } });
  const stored = await db.attempt.findUnique({ where: { id: a.id }, select: { result: true } });
  return (stored?.result ?? result) as unknown as AttemptResult;
}

/** Closes the attempt if its deadline has passed, then scores it. Returns null while still in progress. */
export async function settleAttempt(attemptId: string, userId: string): Promise<{ attempt: LoadedAttempt; result: AttemptResult } | null> {
  let attempt = await loadAttempt(attemptId, userId);
  if (!attempt) return null;
  if (attempt.status === "in_progress" && (await finalizeIfExpired(attempt))) attempt = await loadAttempt(attemptId, userId);
  if (!attempt) return null;
  const result = await ensureResult(attempt);
  return result ? { attempt, result } : null;
}

/** Stored result plus any AI-evaluated written marks, overlaid at read time so the snapshot itself never changes. */
export async function resultWithEvaluations(a: LoadedAttempt, base: AttemptResult): Promise<AttemptResult> {
  const graded = await db.evaluation.findMany({ where: { attemptId: a.id, status: "graded", marks: { not: null } }, select: { questionId: true, marks: true, maxMarks: true } });
  if (graded.length === 0) return base;
  const meta: Record<string, { subject: string; chapterId: string; topicIds: string[] }> = {};
  for (const tq of a.test.questions) meta[tq.question.id] = { subject: tq.question.subject, chapterId: tq.question.chapterId, topicIds: tq.question.topicIds };
  return applyEvaluations(base, meta, graded.map((g) => ({ questionId: g.questionId, marks: g.marks ?? 0, maxMarks: g.maxMarks })));
}

export type { Attempt };
