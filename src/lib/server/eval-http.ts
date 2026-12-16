import { jsonWithIdentity, type Identity } from "./identity";
import { EvalError } from "./evaluation";
import { LimitError } from "./usage";

const STATUS: Record<EvalError["code"], number> = { not_found: 404, not_submitted: 409, not_written: 400, empty: 400, limit: 429, too_long: 413, llm: 502 };

/** Maps evaluator failures to calm, specific HTTP responses. Anything unexpected is logged and reported generically. */
export function evalErrorResponse(identity: Identity, err: unknown): Response {
  if (err instanceof EvalError) return jsonWithIdentity(identity, { error: err.code, message: err.message }, { status: STATUS[err.code] });
  if (err instanceof LimitError) return jsonWithIdentity(identity, { error: err.code, message: err.message, retryAfterSec: err.retryAfterSec }, { status: 429 });
  console.error("written evaluation failed", err);
  return jsonWithIdentity(identity, { error: "internal", message: "Something went wrong. Your answer is saved." }, { status: 500 });
}
