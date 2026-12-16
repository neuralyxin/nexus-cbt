import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";
import { invalidateGlossaryCache } from "@/lib/server/glossary";
import { TermSchema } from "@/lib/server/glossary-schema";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, ctx: RouteContext<"/api/admin/glossary/[id]">): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const body = TermSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid", message: body.error.issues[0]?.message ?? "Invalid term" }, { status: 400 });
  try {
    const term = await db.glossaryTerm.update({ where: { id }, data: body.data });
    invalidateGlossaryCache();
    return Response.json({ term });
  } catch {
    return Response.json({ error: "not_found_or_duplicate" }, { status: 409 });
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/glossary/[id]">): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  await db.glossaryTerm.deleteMany({ where: { id } });
  invalidateGlossaryCache();
  return Response.json({ ok: true });
}
