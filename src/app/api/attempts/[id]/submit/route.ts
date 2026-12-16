import { db } from "@/lib/server/db";
import { finalizeIfExpired } from "@/lib/server/attempt-clock";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";
import { settleAttempt } from "@/lib/server/results";

export const dynamic = "force-dynamic";

/** Locks the attempt. Scoring and review are Phase 3; this only records the submission. */
export async function POST(req: Request, ctx: RouteContext<"/api/attempts/[id]/submit">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  const attempt = await db.attempt.findFirst({ where: { id, userId: identity.userId }, select: { id: true, status: true, startedAt: true, test: { select: { durationSec: true } } } });
  if (!attempt) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });
  const expired = await finalizeIfExpired(attempt);
  if (!expired) {
    const version = (await req.json().catch(() => null))?.version;
    if (!Number.isSafeInteger(version) || version < 0) return jsonWithIdentity(identity, { error: "invalid_version" }, { status: 400 });
    const locked = await db.attempt.updateMany({
      where: { id, userId: identity.userId, status: "in_progress", version },
      data: { status: "submitted", submittedAt: new Date() },
    });
    if (!locked.count) {
      const latest = await db.attempt.findFirst({
        where: { id, userId: identity.userId },
        select: { status: true, version: true, currentIndex: true, answers: { select: { questionId: true, response: true, state: true, timeSpentSec: true } } },
      });
      if (!latest) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });
      if (latest.status !== "submitted") return jsonWithIdentity(identity, { error: "version_conflict", ...latest }, { status: 409 });
    }
  }

  try {
    await settleAttempt(id, identity.userId); // score now so the results page is instant
  } catch (err) {
    // The submission is already saved; the results page will score it on first open instead.
    console.error("scoring at submit failed", err);
  }
  const counts = await db.answer.groupBy({ by: ["state"], where: { attemptId: id }, _count: true });
  return jsonWithIdentity(identity, { status: "submitted", counts: Object.fromEntries(counts.map((c) => [c.state, c._count])) });
}
