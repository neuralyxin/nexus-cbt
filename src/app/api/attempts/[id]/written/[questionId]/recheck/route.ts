import { z } from "zod";
import { evalErrorResponse } from "@/lib/server/eval-http";
import { requestRecheck } from "@/lib/server/evaluation";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

const Body = z.object({ note: z.string().trim().max(500).optional() });

/** "Request recheck": queues the answer for a teacher. The AI marks stay labelled as estimates until it is resolved. */
export async function POST(req: Request, ctx: RouteContext<"/api/attempts/[id]/written/[questionId]/recheck">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id, questionId } = await ctx.params;
  const body = Body.safeParse(await req.json().catch(() => ({})));
  if (!body.success) return jsonWithIdentity(identity, { error: "invalid" }, { status: 400 });
  try {
    await requestRecheck(id, identity.userId, questionId, body.data.note);
    return jsonWithIdentity(identity, { ok: true });
  } catch (err) {
    return evalErrorResponse(identity, err);
  }
}
