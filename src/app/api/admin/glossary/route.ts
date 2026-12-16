import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";
import { invalidateGlossaryCache } from "@/lib/server/glossary";
import { TermSchema } from "@/lib/server/glossary-schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const terms = await db.glossaryTerm.findMany({ orderBy: [{ subject: "asc" }, { en: "asc" }] });
  return Response.json({ terms }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = TermSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid", message: body.error.issues[0]?.message ?? "Invalid term" }, { status: 400 });
  const exists = await db.glossaryTerm.findUnique({ where: { subject_en: { subject: body.data.subject, en: body.data.en } } });
  if (exists) return Response.json({ error: "duplicate", message: "That English term already exists for this subject. Edit it instead." }, { status: 409 });
  const term = await db.glossaryTerm.create({ data: body.data });
  invalidateGlossaryCache();
  return Response.json({ term });
}
