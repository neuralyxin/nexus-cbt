import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";
import { getOrCreateInsights } from "@/lib/server/insights";
import { ensureSyllabus } from "@/lib/server/syllabus";
import { resultWithEvaluations, settleAttempt } from "@/lib/server/results";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Returns cached insights instantly, or builds them once. Always responds with something useful: the rules version if the model can't be used. */
export async function GET(req: Request, ctx: RouteContext<"/api/attempts/[id]/insights">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  await ensureSyllabus();
  const settled = await settleAttempt(id, identity.userId);
  if (!settled) {
    const exists = await db.attempt.findFirst({ where: { id, userId: identity.userId }, select: { id: true } });
    return jsonWithIdentity(identity, { error: exists ? "in_progress" : "not_found" }, { status: exists ? 409 : 404 });
  }
  const config = settled.attempt.test.config as { subject?: string; count?: number };
  // Include AI-evaluated written marks, so the guidance covers the whole test.
  const result = await resultWithEvaluations(settled.attempt, settled.result);
  const insights = await getOrCreateInsights(id, identity.userId, result, config);
  return jsonWithIdentity(identity, { insights });
}
