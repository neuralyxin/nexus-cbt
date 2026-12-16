import { AuthError } from "./auth";
import { jsonWithIdentity, type Identity } from "./identity";

/** Credentials only travel as JSON. Together with SameSite cookies this closes off cross-site form posts. */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return null;
  const body = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

export const asString = (v: unknown, max = 1000): string => (typeof v === "string" ? v.slice(0, max) : "");

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "local").split(",")[0]?.trim() || "local";
}

export function authErrorResponse(identity: Identity, err: unknown): Response {
  if (err instanceof AuthError) return jsonWithIdentity(identity, { error: err.code, message: err.message }, { status: err.status });
  console.error("auth failed", err);
  return jsonWithIdentity(identity, { error: "internal", message: "Something went wrong. Please try again." }, { status: 500 });
}

/** A response that replaces the session cookie (sign up, sign in, sign out, password change). */
export function withCookie(body: unknown, cookie: string, status = 200): Response {
  return Response.json(body, { status, headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" } });
}
