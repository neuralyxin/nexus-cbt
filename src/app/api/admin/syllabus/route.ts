import { z } from "zod";
import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";
import { activeVersionRow, saveRevision, SyllabusEditError } from "@/lib/server/syllabus";
import type { SyllabusChapter } from "@/data/syllabus";

export const dynamic = "force-dynamic";

/** Version history, newest first, plus the active version's full content to start editing from. */
export async function GET(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const active = await activeVersionRow();
  const versions = await db.syllabusVersion.findMany({ orderBy: { createdAt: "desc" }, take: 50, select: { id: true, version: true, note: true, active: true, createdAt: true } });
  return Response.json({ active: active ? { id: active.id, version: active.version, label: active.label, chapters: active.data } : null, versions }, { headers: { "Cache-Control": "no-store" } });
}

const Body = z.object({ chapters: z.array(z.record(z.string(), z.unknown())).min(1).max(400), note: z.string().trim().max(300).optional(), label: z.string().trim().min(3).max(60).optional() });

/** Saves an edited syllabus as a new INACTIVE revision after validating it. Publishing is a separate step. */
export async function POST(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid", message: "Send { chapters: [...] }." }, { status: 400 });
  try {
    const saved = await saveRevision(body.data.chapters as unknown as SyllabusChapter[], body.data.note, body.data.label);
    return Response.json({ ok: true, ...saved });
  } catch (err) {
    if (err instanceof SyllabusEditError) return Response.json({ error: "rejected", message: `${err.problems.length} problem${err.problems.length > 1 ? "s" : ""} found.`, problems: err.problems.slice(0, 25) }, { status: 422 });
    throw err;
  }
}
