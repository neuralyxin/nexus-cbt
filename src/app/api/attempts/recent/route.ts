import { Prisma } from "@prisma/client";
import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";
import type { AttemptResult } from "@/lib/scoring";

export const dynamic = "force-dynamic";

/** The student's last five submitted tests with their scores, for the dashboard's Recent Results strip. */
export async function GET(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  const rows = await db.attempt.findMany({
    where: { userId: identity.userId, status: "submitted", result: { not: Prisma.DbNull } },
    orderBy: { submittedAt: "desc" },
    take: 5,
    select: { id: true, submittedAt: true, result: true, test: { select: { pattern: true, config: true } } },
  });
  return jsonWithIdentity(identity, {
    results: rows.map((r) => {
      const res = r.result as unknown as AttemptResult;
      const cfg = r.test.config as { subject?: string };
      return { id: r.id, pattern: r.test.pattern, subject: cfg.subject ?? null, takenAt: r.submittedAt?.getTime() ?? 0, score: res.totals.marks, total: res.totals.maxMarks };
    }),
  });
}
