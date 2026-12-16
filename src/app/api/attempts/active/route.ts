import { db } from "@/lib/server/db";
import { finalizeIfExpired } from "@/lib/server/attempt-clock";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

/** The student's most recent unfinished test, for the dashboard's "Continue" card. */
export async function GET(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  // Close anything overdue first, so an expired test never shows up as "continue".
  const open = await db.attempt.findMany({ where: { userId: identity.userId, status: "in_progress", test: { durationSec: { not: null } } }, select: { id: true, status: true, startedAt: true, test: { select: { durationSec: true } } } });
  await Promise.all(open.map((a) => finalizeIfExpired(a)));

  const attempt = await db.attempt.findFirst({
    where: { userId: identity.userId, status: "in_progress", test: { questions: { some: {} } } },
    orderBy: { createdAt: "desc" },
    include: { test: { select: { config: true, _count: { select: { questions: true } } } }, _count: { select: { answers: { where: { state: { in: ["answered", "answered_marked"] } } } } } },
  });
  if (!attempt) return jsonWithIdentity(identity, { attempt: null });
  return jsonWithIdentity(identity, { attempt: { id: attempt.id, total: attempt.test._count.questions, answered: attempt._count.answers, config: attempt.test.config } });
}
