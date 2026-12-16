import { z } from "zod";
import { evalErrorResponse } from "@/lib/server/eval-http";
import { gradeTranscript } from "@/lib/server/evaluation";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const Body = z.object({ transcript: z.string().max(20_000) });

/** Grades the text the student confirmed against the step-wise marking scheme. */
export async function POST(req: Request, ctx: RouteContext<"/api/attempts/[id]/written/[questionId]/grade">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id, questionId } = await ctx.params;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return jsonWithIdentity(identity, { error: "invalid" }, { status: 400 });
  try {
    return jsonWithIdentity(identity, { evaluation: await gradeTranscript(id, identity.userId, questionId, body.data.transcript) });
  } catch (err) {
    return evalErrorResponse(identity, err);
  }
}
