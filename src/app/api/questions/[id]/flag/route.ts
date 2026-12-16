import { z } from "zod";
import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

const Body = z.object({
  attemptId: z.string().min(1),
  reason: z.enum(["wrong_answer", "unclear", "wrong_translation", "out_of_syllabus", "other"]),
  note: z.string().trim().max(500).optional(),
});

/** "Report an error": lands in the admin review queue. Only a student who was given the question can report it. */
export async function POST(req: Request, ctx: RouteContext<"/api/questions/[id]/flag">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id: questionId } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonWithIdentity(identity, { error: "invalid" }, { status: 400 });

  const given = await db.testQuestion.findFirst({ where: { questionId, test: { userId: identity.userId, attempts: { some: { id: parsed.data.attemptId } } } }, select: { id: true } });
  if (!given) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });

  // One report per student, question and reason; repeating it just refreshes the note.
  await db.flag.upsert({
    where: { userId_questionId_reason: { userId: identity.userId, questionId, reason: parsed.data.reason } },
    create: { userId: identity.userId, questionId, attemptId: parsed.data.attemptId, reason: parsed.data.reason, note: parsed.data.note },
    update: { note: parsed.data.note },
  });
  // A reported question stops being served from the verified bank until an admin looks at it.
  await db.question.updateMany({ where: { id: questionId, status: "verified" }, data: { status: "flagged" } });
  return jsonWithIdentity(identity, { ok: true });
}
