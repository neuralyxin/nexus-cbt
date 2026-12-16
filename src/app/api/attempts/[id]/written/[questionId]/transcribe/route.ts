import { evalErrorResponse } from "@/lib/server/eval-http";
import { prepareTranscript } from "@/lib/server/evaluation";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Reads the student's photos (if any) and returns the text for them to review. Nothing is graded here. */
export async function POST(req: Request, ctx: RouteContext<"/api/attempts/[id]/written/[questionId]/transcribe">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id, questionId } = await ctx.params;
  try {
    return jsonWithIdentity(identity, { evaluation: await prepareTranscript(id, identity.userId, questionId) });
  } catch (err) {
    return evalErrorResponse(identity, err);
  }
}
