import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

/** The full content of one stored revision, for previewing or starting an edit from it. */
export async function GET(req: Request, ctx: RouteContext<"/api/admin/syllabus/[id]">): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const row = await db.syllabusVersion.findUnique({ where: { id } });
  if (!row) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ id: row.id, version: row.version, label: row.label, note: row.note, active: row.active, chapters: row.data }, { headers: { "Cache-Control": "no-store" } });
}
