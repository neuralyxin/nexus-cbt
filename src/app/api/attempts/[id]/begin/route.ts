import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

/** Starts the clock the first time the student opens the test. Idempotent: later calls return the original start. */
export async function POST(req: Request, ctx: RouteContext<"/api/attempts/[id]/begin">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  await db.attempt.updateMany({ where: { id, userId: identity.userId, startedAt: null }, data: { startedAt: new Date() } });
  const attempt = await db.attempt.findFirst({ where: { id, userId: identity.userId }, select: { startedAt: true } });
  if (!attempt) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });
  return jsonWithIdentity(identity, { startedAt: attempt.startedAt?.getTime() ?? null, serverNow: Date.now() });
}
