import type { Prisma } from "@prisma/client";
import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export const dynamic = "force-dynamic";
const PAGE = 20;

/** Questions waiting for a human: machine-checked but unverified, or flagged by students. */
export async function GET(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const source = url.searchParams.get("source");
  const page = Math.max(0, Number(url.searchParams.get("page") ?? 0) || 0);

  const where: Prisma.QuestionWhereInput = {
    status: status === "flagged" ? "flagged" : status === "unverified" ? "unverified" : { in: ["unverified", "flagged"] },
    ...(source === "pyq" ? { source: "pyq" } : source === "ai_generated" ? { source: "ai_generated" } : {}),
  };
  const [total, rows] = await Promise.all([
    db.question.count({ where }),
    db.question.findMany({ where, orderBy: [{ status: "desc" }, { createdAt: "desc" }], skip: page * PAGE, take: PAGE, include: { flags: { where: { status: "open" }, orderBy: { createdAt: "desc" }, select: { id: true, reason: true, note: true, createdAt: true } } } }),
  ]);
  return Response.json({ total, page, pageSize: PAGE, items: rows.map((q) => ({ id: q.id, source: q.source, status: q.status, type: q.type, subject: q.subject, chapterId: q.chapterId, difficulty: q.difficulty, question: q.question, options: q.options, answer: q.answer, solution: q.solution, optionRationale: q.optionRationale, pyq: q.pyq, flags: q.flags, createdAt: q.createdAt })) }, { headers: { "Cache-Control": "no-store" } });
}
