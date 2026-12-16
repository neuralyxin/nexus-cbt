import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";

function digest(scope: string, value: string): string {
  return createHash("sha256").update(`${scope}\0${value}`).digest("hex");
}

/** Atomically counts an attempt and starts a fresh window after expiry. Safe across app instances. */
export async function consumeRateLimit(scope: string, value: string, max: number, windowMs: number): Promise<boolean> {
  const key = digest(scope, value);
  const [row] = await db.$queryRaw<Array<{ count: number }>>(Prisma.sql`
    INSERT INTO "RateLimitCounter" ("key", "count", "expiresAt")
    VALUES (${key}, 1, now() + (${windowMs} * interval '1 millisecond'))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitCounter"."expiresAt" <= now() THEN 1 ELSE "RateLimitCounter"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimitCounter"."expiresAt" <= now()
        THEN now() + (${windowMs} * interval '1 millisecond') ELSE "RateLimitCounter"."expiresAt" END
    RETURNING "count"
  `);
  return Boolean(row && row.count <= max);
}

export async function clearRateLimit(scope: string, value: string): Promise<void> {
  await db.rateLimitCounter.deleteMany({ where: { key: digest(scope, value) } });
}
