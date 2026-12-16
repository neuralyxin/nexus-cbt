import { env } from "./env";
import { mockComplete } from "./llm-mock";
import { assertCostCap, recordUsage } from "./usage";

export interface LlmRequest {
  system: string;
  user: string;
  /** "generate" uses LLM_MODEL, "verify" the cheaper LLM_VERIFY_MODEL, "vision" LLM_VISION_MODEL. */
  role: "generate" | "verify" | "vision";
  maxTokens: number;
  /** Image data URLs for the vision role. */
  images?: string[];
}

export interface LlmResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export class LlmError extends Error {}

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const RETRYABLE = new Set([408, 429, 500, 502, 503, 529]);

async function anthropic(req: LlmRequest): Promise<LlmResult> {
  const e = env();
  if (req.images?.length) throw new LlmError("Image input is not wired for the anthropic provider; use groq for handwriting transcription.");
  const model = modelFor(req.role);
  let lastError = "unknown error";

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
    let res: Response;
    try {
      res = await fetch(ANTHROPIC_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": e.LLM_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model, max_tokens: req.maxTokens, system: req.system, messages: [{ role: "user", content: req.user }] }),
        signal: AbortSignal.timeout(55_000),
      });
    } catch (err) {
      lastError = err instanceof Error ? err.message : "network error";
      continue;
    }
    if (res.ok) {
      const body = (await res.json()) as { content?: Array<{ type: string; text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
      const text = (body.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
      return { text, inputTokens: body.usage?.input_tokens ?? 0, outputTokens: body.usage?.output_tokens ?? 0 };
    }
    lastError = `HTTP ${res.status}`;
    if (!RETRYABLE.has(res.status)) {
      // Never echo the provider's error body to a client; it can contain request details.
      throw new LlmError(`LLM request rejected (${res.status})`);
    }
  }
  throw new LlmError(`LLM unavailable after retries (${lastError})`);
}

// Groq speaks the OpenAI chat-completions protocol. JSON mode makes the reply syntactically valid JSON;
// our zod schemas and the verification pass still decide whether a question is acceptable.
const GROQ_URL = "https://api.groq.com/openai/v1";

function modelFor(role: LlmRequest["role"]): string {
  const e = env();
  return role === "generate" ? e.LLM_MODEL : role === "verify" ? e.LLM_VERIFY_MODEL : e.LLM_VISION_MODEL;
}

const RATE_LIMIT_BUDGET_MS = 40_000;

/** Parses Groq's "1.155s", "532ms", "12m57.6s" reset hints, or Retry-After seconds. Returns ms, capped at 30 s. */
export function rateLimitWaitMs(headers: Headers): number | null {
  const retryAfter = Number(headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter, 30) * 1000;
  const reset = headers.get("x-ratelimit-reset-tokens");
  if (!reset) return null;
  let ms = 0;
  for (const m of reset.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/g)) {
    const n = Number(m[1]);
    ms += m[2] === "ms" ? n : m[2] === "s" ? n * 1000 : m[2] === "m" ? n * 60_000 : n * 3_600_000;
  }
  // A little slack so the retry lands after the window has actually refilled.
  return ms > 0 ? Math.min(ms + 500, 30_000) : null;
}

async function groq(req: LlmRequest): Promise<LlmResult> {
  const e = env();
  const model = modelFor(req.role);
  const base = (e.LLM_BASE_URL ?? GROQ_URL).replace(/\/$/, "");
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: req.system },
      // Images go in the user turn as content parts; text-only requests keep the plain-string form.
      { role: "user", content: req.images?.length ? [{ type: "text", text: req.user }, ...req.images.map((url) => ({ type: "image_url", image_url: { url } }))] : req.user },
    ],
    max_completion_tokens: req.maxTokens,
    temperature: req.role === "generate" ? 0.7 : 0,
    response_format: { type: "json_object" },
  };
  // gpt-oss models reason before answering; "low" keeps latency and token spend down for this task.
  if (model.startsWith("openai/gpt-oss")) body.reasoning_effort = req.role === "verify" ? "medium" : "low";

  let lastError = "unknown error";
  const started = Date.now();
  for (let attempt = 0; attempt < 5; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${e.LLM_API_KEY}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(55_000),
      });
    } catch (err) {
      lastError = err instanceof Error ? err.message : "network error";
      await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
      continue;
    }
    if (res.ok) {
      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string | null } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      return { text: json.choices?.[0]?.message?.content ?? "", inputTokens: json.usage?.prompt_tokens ?? 0, outputTokens: json.usage?.completion_tokens ?? 0 };
    }
    lastError = `HTTP ${res.status}`;
    if (!RETRYABLE.has(res.status)) throw new LlmError(`LLM request rejected (${res.status})`);
    // Free tiers cap tokens per minute. Wait for the window Groq reports, but give up before a serverless
    // function would time out, so the student gets a partial test instead of a hang.
    const waitMs = rateLimitWaitMs(res.headers) ?? 800 * 2 ** attempt;
    if (Date.now() - started + waitMs > RATE_LIMIT_BUDGET_MS) break;
    await new Promise((r) => setTimeout(r, waitMs));
  }
  throw new LlmError(`LLM unavailable after retries (${lastError})`);
}

/** Every LLM call in the app goes through here: cap check, call, usage record. */
export async function callLlm(userId: string, kind: string, req: LlmRequest): Promise<LlmResult> {
  await assertCostCap(userId);
  const provider = env().LLM_PROVIDER;
  const result = provider === "mock" ? mockComplete(req) : provider === "groq" ? await groq(req) : await anthropic(req);
  await recordUsage(userId, kind, result.inputTokens, result.outputTokens, req.role);
  return result;
}

/** Pulls the first JSON object out of a model reply, tolerating prose or code fences around it. */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new LlmError("model reply contained no JSON");
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new LlmError("model reply was not valid JSON");
  }
}
