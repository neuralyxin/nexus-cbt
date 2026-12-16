import { z } from "zod";
import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

const Body = z.object({ marks: z.number().min(0), note: z.string().trim().max(300).optional() });

/** A teacher confirms or changes the AI's marks. The result then shows as teacher-reviewed, not AI-estimated. */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/rechecks/[id]">): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid" }, { status: 400 });
  const ev = await db.evaluation.findUnique({ where: { id } });
  if (!ev || ev.recheck !== "requested") return Response.json({ error: "not_found" }, { status: 404 });
  const marks = Math.min(Math.round(body.data.marks * 2) / 2, ev.maxMarks);
  await db.$transaction([
    db.evaluation.update({ where: { id }, data: { marks, recheck: "resolved", recheckNote: body.data.note ?? ev.recheckNote } }),
    // The cached insights were built from the old marks.
    db.insight.deleteMany({ where: { attemptId: ev.attemptId } }),
  ]);
  return Response.json({ ok: true, marks });
}
