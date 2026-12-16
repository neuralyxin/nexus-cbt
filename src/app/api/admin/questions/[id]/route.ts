import { z } from "zod";
import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

const Body = z.object({ action: z.enum(["verify", "flag", "dismiss_flags", "delete"]) });

export async function POST(req: Request, ctx: RouteContext<"/api/admin/questions/[id]">): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid" }, { status: 400 });

  const q = await db.question.findUnique({ where: { id }, select: { source: true, pyq: true, _count: { select: { testQuestions: true } } } });
  if (!q) return Response.json({ error: "not_found" }, { status: 404 });

  switch (body.data.action) {
    case "verify": {
      const meta = q.pyq as { hi_source?: string } | null;
      // A past-year question without real Hindi would show English twice in "Both" mode: not ready to serve.
      if (q.source === "pyq" && meta?.hi_source === "missing") return Response.json({ error: "hindi_missing", message: "Add or translate the Hindi before approving this question." }, { status: 409 });
      await db.$transaction([db.question.update({ where: { id }, data: { status: "verified" } }), db.flag.updateMany({ where: { questionId: id, status: "open" }, data: { status: "resolved" } })]);
      break;
    }
    case "flag":
      await db.question.update({ where: { id }, data: { status: "flagged" } });
      break;
    case "dismiss_flags":
      await db.$transaction([db.flag.updateMany({ where: { questionId: id, status: "open" }, data: { status: "dismissed" } }), db.question.update({ where: { id }, data: { status: "unverified" } })]);
      break;
    case "delete":
      // A question already given to students must stay so their results and reviews keep working.
      if (q._count.testQuestions > 0) return Response.json({ error: "in_use", message: "This question is part of students' tests, so it can't be deleted. Flag it instead to stop it being served." }, { status: 409 });
      await db.question.delete({ where: { id } });
      break;
  }
  return Response.json({ ok: true });
}
