import { Prisma } from "@prisma/client";
import { allChapters } from "@/data/syllabus";
import { dashboardData } from "@/lib/dashboard-data";
import { applyEvaluations, type AttemptResult } from "@/lib/scoring";
import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";
import { ensureSyllabus } from "@/lib/server/syllabus";
import { finalizeIfExpired } from "@/lib/server/attempt-clock";
import type { ExamTarget, MistakeType } from "@/lib/types";

export async function GET(req: Request) {
  const identity = await resolveIdentity(req);
  const { userId } = identity;
  const now = Date.now();
  const [rows, tags, openAttempts] = await Promise.all([
    db.attempt.findMany({
      where: { userId, status: "submitted", result: { not: Prisma.DbNull }, submittedAt: { not: null } },
      orderBy: { submittedAt: "desc" },
      select: { id: true, submittedAt: true, result: true, evaluations: {
        where: { status: "graded", marks: { not: null } }, select: { questionId: true, marks: true, maxMarks: true }
      } },
    }),
    db.answer.groupBy({by: ["mistakeType"], where: { attempt: {userId, status: "submitted"}, mistakeType: {not: null}, updatedAt: {gte: new Date(now - 30*86400000)} }, _count: true}),
    db.attempt.findMany({ where: { userId, status: "in_progress", test: { durationSec: { not: null } } }, select: { id: true, status: true, startedAt: true, test: { select: { durationSec: true } } } }),
    ensureSyllabus(),
  ]);
  await Promise.all(openAttempts.map(finalizeIfExpired));
  const ids = [...new Set(rows.flatMap(row => row.evaluations.map(e => e.questionId)))];
  const questions = ids.length ? await db.question.findMany({where: {id: {in: ids}}, select: {id: true, subject: true, chapterId: true, topicIds: true}}) : [];
  const meta = Object.fromEntries(questions.map(q => [q.id,q]));
  const history = rows.map(row => {
    const base = row.result as unknown as AttemptResult;
    const result = row.evaluations.length ? applyEvaluations(base, meta, row.evaluations.map(e => ({...e, marks: e.marks ?? 0}))) : base;
    return {id: row.id, takenAt: row.submittedAt!.getTime(), pattern: base.pattern as ExamTarget, result};
  });
  const mistakes = tags.map(t => ({type: t.mistakeType as MistakeType, count: t._count}));
  const chapters = allChapters();
  const activeAttempt = await db.attempt.findFirst({
    where: { userId, status: "in_progress", test: { questions: { some: {} } } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      _count: { select: { answers: { where: { state: { in: ["answered", "answered_marked"] } } } } },
      test: { select: { pattern: true, _count: { select: { questions: true } } } },
    },
  });
  const active = activeAttempt ? {
    id: activeAttempt.id,
    total: activeAttempt.test._count.questions,
    answered: activeAttempt._count.answers,
    pattern: activeAttempt.test.pattern as ExamTarget,
  } : null;
  const data = {
    PCM: dashboardData(history, chapters, "PCM", mistakes, now),
    PCB: dashboardData(history, chapters, "PCB", mistakes, now),
  };
  if (active) {
    const label = active.pattern === "UP_BOARD" ? { en: "UP Board", hi: "यूपी बोर्ड" }
      : active.pattern === "JEE_MAIN" ? { en: "JEE Main", hi: "जेईई मेन" }
      : active.pattern === "JEE_ADV" ? { en: "JEE Advanced", hi: "जेईई एडवांस्ड" }
      : { en: "NEET", hi: "नीट" };
    for (const stream of ["PCM", "PCB"] as const) {
      data[stream].inProgress = {
        id: active.id, total: active.total, answered: active.answered,
        title: { en: `${label.en} practice test`, hi: `${label.hi} अभ्यास टेस्ट` },
      };
    }
  }
  return jsonWithIdentity(identity, data);
}
