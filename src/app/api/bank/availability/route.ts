import { db } from "@/lib/server/db";
import { eligiblePyq } from "@/lib/pyq-eligibility";
import { EXAM_PATTERNS } from "@/data/exam-patterns";
import type { ExamTarget } from "@/lib/types";

export const dynamic = "force-dynamic";

/** How many servable past-year questions exist, so the Test Builder can enable "Past-year questions only". */
export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const subject = params.get("subject");
  const pattern = params.get("pattern");
  if (!pattern || !(Object.hasOwn(EXAM_PATTERNS, pattern))) return Response.json({ error: "invalid_pattern" }, { status: 400 });
  const rows = await db.question.findMany({ where: { source: "pyq", status: "verified", ...(subject ? { subject } : {}) }, select: { pyq: true, chapterId: true } });
  const usable = rows.filter((r) => eligiblePyq("pyq", r.pyq, pattern as ExamTarget));
  return Response.json({ pyq: usable.length, chapters: [...new Set(usable.map((r) => r.chapterId))] }, { headers: { "Cache-Control": "no-store" } });
}
