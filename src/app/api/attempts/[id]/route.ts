import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";
import { finalizeIfExpired } from "@/lib/server/attempt-clock";
import { toPublic } from "@/lib/server/generate";

export const dynamic = "force-dynamic";

/** Everything the test screen needs to start or resume. Answer keys and solutions are never included. */
export async function GET(req: Request, ctx: RouteContext<"/api/attempts/[id]">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  const attempt = await db.attempt.findFirst({
    where: { id, userId: identity.userId },
    include: {
      answers: true,
      test: { include: { questions: { orderBy: { position: "asc" }, include: { question: true } } } },
    },
  });
  if (!attempt) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });
  const expired = await finalizeIfExpired(attempt);

  return jsonWithIdentity(identity, {
    id: attempt.id,
    status: expired ? "submitted" : attempt.status,
    version: attempt.version,
    currentIndex: attempt.currentIndex,
    startedAt: attempt.startedAt?.getTime() ?? null,
    durationSec: attempt.test.durationSec,
    pattern: attempt.test.pattern,
    config: attempt.test.config,
    serverNow: Date.now(),
    questions: attempt.test.questions.map((tq) => toPublic(tq.question)),
    answers: attempt.answers.map((a) => ({ questionId: a.questionId, response: a.response, state: a.state, timeSpentSec: a.timeSpentSec })),
  });
}
