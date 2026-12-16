import { ADMIN_USER_ID } from "./admin";
import { db } from "./db";
import { env } from "./env";

export class LimitError extends Error {
  constructor(
    public readonly code: "rate_limited" | "cost_cap_user" | "cost_cap_global",
    message: string,
    public readonly retryAfterSec?: number,
  ) {
    super(message);
  }
}

/** USD per million tokens equals micro-dollars per token, so the arithmetic stays integer. */
export type LlmRole = "generate" | "verify" | "vision";

export function costMicros(inputTokens: number, outputTokens: number, role: LlmRole = "generate"): number {
  const e = env();
  // An unset verify price falls back to the generation price, which only ever over-counts.
  const verifyIn = e.LLM_VERIFY_PRICE_IN_PER_MTOK ?? e.LLM_PRICE_IN_PER_MTOK;
  const verifyOut = e.LLM_VERIFY_PRICE_OUT_PER_MTOK ?? e.LLM_PRICE_OUT_PER_MTOK;
  const priceIn = role === "generate" ? e.LLM_PRICE_IN_PER_MTOK : role === "verify" ? verifyIn : (e.LLM_VISION_PRICE_IN_PER_MTOK ?? verifyIn);
  const priceOut = role === "generate" ? e.LLM_PRICE_OUT_PER_MTOK : role === "verify" ? verifyOut : (e.LLM_VISION_PRICE_OUT_PER_MTOK ?? verifyOut);
  return Math.ceil(inputTokens * priceIn + outputTokens * priceOut);
}

function startOfUtcDay(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export async function recordUsage(userId: string, kind: string, inputTokens: number, outputTokens: number, role: LlmRole = "generate"): Promise<void> {
  await db.usageLog.create({ data: { userId, kind, inputTokens, outputTokens, costMicros: costMicros(inputTokens, outputTokens, role) } });
}

/** Called before starting a generation request. */
export async function assertRateLimit(userId: string): Promise<void> {
  const limit = env().GENERATE_RATE_PER_HOUR;
  const since = new Date(Date.now() - 3_600_000);
  const recent = await db.usageLog.findMany({ where: { userId, kind: "generate_request", createdAt: { gte: since } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  if (recent.length >= limit) {
    const oldest = recent[0]?.createdAt.getTime() ?? Date.now();
    throw new LimitError("rate_limited", "Too many tests built this hour.", Math.max(1, Math.ceil((oldest + 3_600_000 - Date.now()) / 1000)));
  }
}

/** Called before every LLM call, so a long generation stops the moment a cap is hit. */
export async function assertCostCap(userId: string): Promise<void> {
  const e = env();
  const since = startOfUtcDay();
  const [mine, all] = await Promise.all([
    db.usageLog.aggregate({ where: { userId, createdAt: { gte: since } }, _sum: { costMicros: true } }),
    db.usageLog.aggregate({ where: { createdAt: { gte: since } }, _sum: { costMicros: true } }),
  ]);
  const secondsToMidnight = Math.ceil((since.getTime() + 86_400_000 - Date.now()) / 1000);
  if (userId !== ADMIN_USER_ID && (mine._sum.costMicros ?? 0) >= e.DAILY_COST_CAP_USD_PER_USER * 1_000_000) throw new LimitError("cost_cap_user", "Daily AI limit reached.", secondsToMidnight);
  if ((all._sum.costMicros ?? 0) >= e.DAILY_COST_CAP_USD_GLOBAL * 1_000_000) throw new LimitError("cost_cap_global", "AI generation is paused for today.", secondsToMidnight);
}
