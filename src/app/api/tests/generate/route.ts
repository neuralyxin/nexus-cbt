import { TestConfigSchema, type GenerateEvent } from "@/lib/test-config";
import { resolveIdentity } from "@/lib/server/identity";
import { runGeneration, validateConfig } from "@/lib/server/generate";
import { ensureSyllabus } from "@/lib/server/syllabus";
import { assertRateLimit, LimitError, recordUsage } from "@/lib/server/usage";

// Streaming generation can outlast the default function timeout on serverless hosts.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const line = (e: GenerateEvent) => new TextEncoder().encode(`${JSON.stringify(e)}\n`);

export async function POST(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  const headers = new Headers({ "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
  if (identity.setCookie) headers.append("Set-Cookie", identity.setCookie);

  const fail = (status: number, event: GenerateEvent) => new Response(line(event), { status, headers });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, { type: "error", code: "invalid", message: "Request body must be JSON." });
  }
  const parsed = TestConfigSchema.safeParse(body);
  if (!parsed.success) return fail(400, { type: "error", code: "invalid", message: "That test setup isn't valid. Please check your choices." });
  await ensureSyllabus();
  const problem = validateConfig(parsed.data);
  if (problem) return fail(400, { type: "error", code: "invalid", message: problem });

  try {
    await assertRateLimit(identity.userId);
  } catch (err) {
    if (err instanceof LimitError) {
      const h = new Headers(headers);
      if (err.retryAfterSec) h.set("Retry-After", String(err.retryAfterSec));
      return new Response(line({ type: "error", code: err.code, message: err.message, retryAfterSec: err.retryAfterSec }), { status: 429, headers: h });
    }
    throw err;
  }
  await recordUsage(identity.userId, "generate_request", 0, 0);

  const config = parsed.data;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of runGeneration(identity.userId, config)) controller.enqueue(line(event));
      } catch (err) {
        // Log details server-side; the student sees a calm, generic message.
        console.error("generation failed", err);
        controller.enqueue(line({ type: "error", code: "internal", message: "Something went wrong while building your test. Please try again." }));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers });
}
