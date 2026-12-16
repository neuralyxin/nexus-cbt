import { Prisma } from "@prisma/client";
import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";
import { env } from "@/lib/server/env";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const e = env();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [daily, today, topUsers, bank, flagsOpen, rechecksOpen, tests7, submitted7] = await Promise.all([
    db.$queryRaw<Array<{ day: Date; kind: string; calls: bigint; tin: bigint; tout: bigint; micros: bigint }>>(Prisma.sql`
      SELECT date_trunc('day', "createdAt") AS day, kind, count(*) AS calls, coalesce(sum("inputTokens"),0) AS tin, coalesce(sum("outputTokens"),0) AS tout, coalesce(sum("costMicros"),0) AS micros
      FROM "UsageLog" WHERE "createdAt" > now() - interval '14 days' AND kind <> 'generate_request'
      GROUP BY 1, 2 ORDER BY 1 DESC, 2`),
    db.usageLog.aggregate({ where: { createdAt: { gte: startOfDay } }, _sum: { costMicros: true } }),
    db.usageLog.groupBy({ by: ["userId"], where: { createdAt: { gte: startOfDay } }, _sum: { costMicros: true }, orderBy: { _sum: { costMicros: "desc" } }, take: 5 }),
    db.question.groupBy({ by: ["source", "status"], _count: true }),
    db.flag.count({ where: { status: "open" } }),
    db.evaluation.count({ where: { recheck: "requested" } }),
    db.test.count({ where: { createdAt: { gt: new Date(Date.now() - 7 * 86_400_000) } } }),
    db.attempt.count({ where: { status: "submitted", submittedAt: { gt: new Date(Date.now() - 7 * 86_400_000) } } }),
  ]);

  return Response.json({
    caps: { perUserUsd: e.DAILY_COST_CAP_USD_PER_USER, globalUsd: e.DAILY_COST_CAP_USD_GLOBAL },
    todayUsd: (today._sum.costMicros ?? 0) / 1_000_000,
    daily: daily.map((r) => ({ day: r.day.toISOString().slice(0, 10), kind: r.kind, calls: Number(r.calls), tokensIn: Number(r.tin), tokensOut: Number(r.tout), usd: Number(r.micros) / 1_000_000 })),
    topUsers: topUsers.map((u) => ({ user: u.userId === "system-admin" ? "admin imports" : `…${u.userId.slice(-6)}`, usd: (u._sum.costMicros ?? 0) / 1_000_000 })),
    bank: bank.map((b) => ({ source: b.source, status: b.status, count: b._count })),
    flagsOpen, rechecksOpen, tests7, submitted7,
  }, { headers: { "Cache-Control": "no-store" } });
}
