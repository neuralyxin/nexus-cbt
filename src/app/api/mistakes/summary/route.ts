import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

/** Counts of the mistake tags the student has set in the last 30 days; feeds the dashboard's Weakness Analysis. */
export async function GET(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  const since = new Date(Date.now() - 30 * 86_400_000);
  const rows = await db.answer.groupBy({
    by: ["mistakeType"],
    where: { attempt: { userId: identity.userId }, mistakeType: { not: null }, updatedAt: { gte: since } },
    _count: true,
  });
  return jsonWithIdentity(identity, { mistakes: rows.flatMap((r) => (r.mistakeType ? [{ type: r.mistakeType, count: r._count }] : [])) });
}
