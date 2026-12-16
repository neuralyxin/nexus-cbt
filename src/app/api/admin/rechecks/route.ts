import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const rows = await db.evaluation.findMany({ where: { recheck: "requested" }, orderBy: { updatedAt: "asc" }, take: 50 });
  const questions = await db.question.findMany({ where: { id: { in: rows.map((r) => r.questionId) } }, select: { id: true, question: true, solution: true, markingScheme: true } });
  const byId = new Map(questions.map((q) => [q.id, q]));
  return Response.json({
    items: rows.map((r) => ({ id: r.id, attemptId: r.attemptId, question: byId.get(r.questionId) ?? null, transcript: r.transcript, source: r.transcriptSource, marks: r.marks, maxMarks: r.maxMarks, steps: r.steps, feedback: r.feedback, confidence: r.confidence, studentNote: r.recheckNote })),
  }, { headers: { "Cache-Control": "no-store" } });
}
