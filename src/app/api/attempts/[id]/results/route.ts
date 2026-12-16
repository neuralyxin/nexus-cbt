import { EXAM_PATTERNS } from "@/data/exam-patterns";
import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";
import { toView } from "@/lib/server/evaluation";
import { loadAttempt, resultWithEvaluations, settleAttempt } from "@/lib/server/results";
import type { ExamTarget } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * The scored result plus a full review of every question. This is the only place answer keys, solutions
 * and option rationales leave the server, and only after the attempt is submitted.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/attempts/[id]/results">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;

  const exists = await loadAttempt(id, identity.userId);
  if (!exists) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });

  const settled = await settleAttempt(id, identity.userId);
  if (!settled) return jsonWithIdentity(identity, { error: "in_progress" }, { status: 409 });
  const { attempt } = settled;
  const result = await resultWithEvaluations(attempt, settled.result);
  const evaluations = new Map((await db.evaluation.findMany({ where: { attemptId: id } })).map((e) => [e.questionId, e]));

  const answerBy = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const outcomeBy = new Map(result.questions.map((q) => [q.questionId, q]));
  const flagged = await db.flag.findMany({ where: { userId: identity.userId, attemptId: id }, select: { questionId: true } });
  const flaggedIds = new Set(flagged.map((f) => f.questionId));

  return jsonWithIdentity(identity, {
    attempt: {
      id: attempt.id,
      pattern: attempt.test.pattern,
      patternLabel: EXAM_PATTERNS[attempt.test.pattern as ExamTarget]?.label,
      startedAt: attempt.startedAt?.getTime() ?? null,
      submittedAt: attempt.submittedAt?.getTime() ?? null,
      durationSec: attempt.test.durationSec,
      config: attempt.test.config,
    },
    result,
    review: attempt.test.questions.map((tq, position) => {
      const q = tq.question;
      const ans = answerBy.get(q.id);
      const scored = outcomeBy.get(q.id);
      return {
        position,
        questionId: q.id,
        type: q.type,
        subject: q.subject,
        chapterId: q.chapterId,
        topicIds: q.topicIds,
        difficulty: q.difficulty,
        question: q.question,
        options: q.options,
        answer: q.answer,
        solution: q.solution,
        optionRationale: q.optionRationale,
        markingScheme: q.markingScheme,
        concepts: q.concepts,
        ncertRef: q.ncertRef,
        source: q.source,
        response: ans?.response ?? null,
        mistakeType: ans?.mistakeType ?? null,
        outcome: scored?.outcome ?? "skipped",
        marks: scored?.marks ?? 0,
        maxMarks: scored?.maxMarks ?? 0,
        timeSpentSec: scored?.timeSpentSec ?? 0,
        targetSec: scored?.targetSec ?? 0,
        fastWrong: scored?.fastWrong ?? false,
        marked: scored?.marked ?? false,
        reported: flaggedIds.has(q.id),
        pyq: q.pyq,
        evaluation: toView(evaluations.get(q.id) ?? null),
      };
    }),
  });
}
