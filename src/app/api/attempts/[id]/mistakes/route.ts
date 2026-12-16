import { z } from "zod";
import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

const MISTAKE_TYPES = ["conceptual", "calculation", "misread", "time", "skipped"] as const;

const Body = z.object({ questionId: z.string().min(1), mistakeType: z.enum(MISTAKE_TYPES).nullable() });

/** The student's own label for why a question went wrong. These tags feed Weakness Analysis. */
export async function PUT(req: Request, ctx: RouteContext<"/api/attempts/[id]/mistakes">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonWithIdentity(identity, { error: "invalid" }, { status: 400 });

  const attempt = await db.attempt.findFirst({ where: { id, userId: identity.userId }, select: { status: true, test: { select: { questions: { where: { questionId: parsed.data.questionId }, select: { id: true } } } } } });
  if (!attempt || attempt.test.questions.length === 0) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });
  if (attempt.status !== "submitted") return jsonWithIdentity(identity, { error: "in_progress" }, { status: 409 });

  // A skipped question may never have had an Answer row, so create it if needed.
  await db.answer.upsert({
    where: { attemptId_questionId: { attemptId: id, questionId: parsed.data.questionId } },
    create: { attemptId: id, questionId: parsed.data.questionId, state: "not_visited", mistakeType: parsed.data.mistakeType },
    update: { mistakeType: parsed.data.mistakeType },
  });
  return jsonWithIdentity(identity, { ok: true });
}
