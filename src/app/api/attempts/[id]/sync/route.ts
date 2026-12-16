import { z } from "zod";
import { db } from "@/lib/server/db";
import { finalizeIfExpired } from "@/lib/server/attempt-clock";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";
import { responseForDb } from "@/lib/server/sync-response";

export const dynamic = "force-dynamic";

const ResponseSchema = z.union([
  z.object({ kind: z.literal("options"), ids: z.array(z.enum(["A", "B", "C", "D"])).max(4) }),
  z.object({ kind: z.literal("number"), value: z.string().max(40) }),
  z.object({ kind: z.literal("written"), text: z.string().max(20_000), photoIds: z.array(z.string()).max(3) }),
]);

const SyncSchema = z.object({
  version: z.number().int().min(0),
  currentIndex: z.number().int().min(0).max(200),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        response: ResponseSchema.nullable(),
        state: z.enum(["not_visited", "not_answered", "answered", "marked", "answered_marked"]),
        timeSpentSec: z.number().int().min(0).max(86_400),
      }),
    )
    .max(100),
});

/**
 * Idempotent upsert of the answers that changed on the device. Safe to retry any number of times,
 * which is what makes flaky 4G harmless: the device keeps its copy until the server confirms.
 */
export async function PUT(req: Request, ctx: RouteContext<"/api/attempts/[id]/sync">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  const parsed = SyncSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonWithIdentity(identity, { error: "invalid" }, { status: 400 });

  const attempt = await db.attempt.findFirst({
    where: { id, userId: identity.userId },
    select: { id: true, status: true, startedAt: true, test: { select: { durationSec: true, questions: { select: { questionId: true } } } } },
  });
  if (!attempt) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });
  if (await finalizeIfExpired(attempt)) return jsonWithIdentity(identity, { error: "submitted" }, { status: 409 });

  const allowed = new Set(attempt.test.questions.map((q) => q.questionId));
  const answers = parsed.data.answers.filter((a) => allowed.has(a.questionId));

  // The compare and all answer writes share one transaction. A stale device must never overwrite
  // another device's answers, even when two requests arrive at the same time.
  const updated = await db.$transaction(async (tx) => {
    const claimed = await tx.attempt.updateMany({
      where: { id, userId: identity.userId, status: "in_progress", version: parsed.data.version },
      data: { currentIndex: parsed.data.currentIndex, version: { increment: 1 } },
    });
    if (claimed.count === 0) return null;
    for (const a of answers) {
      const response = responseForDb(a.response);
      await tx.answer.upsert({
        where: { attemptId_questionId: { attemptId: id, questionId: a.questionId } },
        create: { attemptId: id, questionId: a.questionId, response, state: a.state, timeSpentSec: a.timeSpentSec },
        update: { response, state: a.state, timeSpentSec: a.timeSpentSec },
      });
    }
    return parsed.data.version + 1;
  });
  if (updated === null) {
    const latest = await db.attempt.findFirst({ where: { id, userId: identity.userId }, select: { status: true, version: true, currentIndex: true, answers: { select: { questionId: true, response: true, state: true, timeSpentSec: true } } } });
    if (!latest || latest.status === "submitted") return jsonWithIdentity(identity, { error: "submitted" }, { status: 409 });
    return jsonWithIdentity(identity, { error: "version_conflict", version: latest.version, currentIndex: latest.currentIndex, answers: latest.answers }, { status: 409 });
  }
  return jsonWithIdentity(identity, { version: updated, saved: answers.length });
}
