import { requireAdmin } from "@/lib/server/admin";
import { activateRevision } from "@/lib/server/syllabus";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: RouteContext<"/api/admin/syllabus/[id]/activate">): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const version = await activateRevision(id);
  return version ? Response.json({ ok: true, version }) : Response.json({ error: "not_found" }, { status: 404 });
}
