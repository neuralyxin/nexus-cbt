import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

const MAX_BYTES = 1_500_000;
const MAX_PER_QUESTION = 3;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Raw image body; the question id travels in the `x-question-id` header. The client downsizes photos first. */
export async function POST(req: Request, ctx: RouteContext<"/api/attempts/[id]/uploads">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  const questionId = req.headers.get("x-question-id") ?? "";
  const mime = (req.headers.get("content-type") ?? "").split(";")[0] ?? "";
  if (!ALLOWED.has(mime)) return jsonWithIdentity(identity, { error: "unsupported_type" }, { status: 415 });

  const attempt = await db.attempt.findFirst({
    where: { id, userId: identity.userId },
    select: { status: true, test: { select: { questions: { where: { questionId, question: { type: "written" } }, select: { id: true } } } } },
  });
  if (!attempt || attempt.test.questions.length === 0) return jsonWithIdentity(identity, { error: "not_found" }, { status: 404 });
  if (attempt.status === "submitted") return jsonWithIdentity(identity, { error: "submitted" }, { status: 409 });

  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return jsonWithIdentity(identity, { error: "bad_size" }, { status: 413 });

  // The client picks the id, so a retried upload after a dropped response is a no-op, not a duplicate.
  const uploadId = req.headers.get("x-upload-id") ?? "";
  if (!/^[a-z0-9]{10,40}$/.test(uploadId)) return jsonWithIdentity(identity, { error: "bad_id" }, { status: 400 });
  const existing = await db.upload.findUnique({ where: { id: uploadId }, select: { attemptId: true } });
  if (existing) return jsonWithIdentity(identity, existing.attemptId === id ? { id: uploadId } : { error: "conflict" }, { status: existing.attemptId === id ? 200 : 409 });

  const count = await db.upload.count({ where: { attemptId: id, questionId } });
  if (count >= MAX_PER_QUESTION) return jsonWithIdentity(identity, { error: "too_many" }, { status: 409 });

  await db.upload.create({ data: { id: uploadId, attemptId: id, questionId, mime, data: bytes } });
  return jsonWithIdentity(identity, { id: uploadId });
}

/** Lets the student see (and the evaluator later fetch) an uploaded page. Only the owner can read it. */
export async function GET(req: Request, ctx: RouteContext<"/api/attempts/[id]/uploads">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  const uploadId = new URL(req.url).searchParams.get("u") ?? "";
  const row = await db.upload.findFirst({ where: { id: uploadId, attemptId: id, attempt: { userId: identity.userId } } });
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.data), { headers: { "Content-Type": row.mime, "Cache-Control": "private, max-age=3600" } });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/attempts/[id]/uploads">): Promise<Response> {
  const identity = await resolveIdentity(req);
  const { id } = await ctx.params;
  const uploadId = new URL(req.url).searchParams.get("u") ?? "";
  const { count } = await db.upload.deleteMany({ where: { id: uploadId, attemptId: id, attempt: { userId: identity.userId, status: "in_progress" } } });
  return jsonWithIdentity(identity, { deleted: count });
}
