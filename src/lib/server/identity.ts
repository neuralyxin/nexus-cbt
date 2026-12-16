import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { env } from "./env";

// Identity is a signed, HttpOnly cookie holding a User id. A guest's cookie is just the id. An account's cookie also
// carries the user's sessionVersion, so changing the password (which bumps it) signs every other device out.

const COOKIE = "nexus_uid";
const ONE_YEAR = 60 * 60 * 24 * 365;

const sign = (payload: string) => createHmac("sha256", env().SESSION_SECRET).update(payload).digest("base64url");

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

function verify(value: string | null): string | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(payload));
  return given.length === expected.length && timingSafeEqual(given, expected) ? payload : null;
}

export interface Account {
  email: string;
  name: string | null;
}

export interface Identity {
  userId: string;
  /** Set when the visitor is signed in to an account; null for a guest. */
  account: Account | null;
  /** Present only when a cookie must be sent with the response (new guest, sign in, sign out). */
  setCookie?: string;
}

function cookieHeader(payload: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ONE_YEAR}${secure}`;
}

/** The Set-Cookie value that makes the browser act as this user. */
export function sessionCookieFor(user: { id: string; passwordHash: string | null; sessionVersion: number }): string {
  return cookieHeader(user.passwordHash ? `${user.id}:${user.sessionVersion}` : user.id);
}

export const clearSessionCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export async function resolveIdentity(req: Request): Promise<Identity> {
  const payload = verify(readCookie(req.headers.get("cookie"), COOKIE));
  if (payload) {
    const [id, version] = payload.split(":");
    const user = id ? await db.user.findUnique({ where: { id }, select: { id: true, email: true, name: true, passwordHash: true, sessionVersion: true } }) : null;
    if (user) {
      // An account needs the matching version: an old cookie must not outlive a password change.
      if (!user.passwordHash) return { userId: user.id, account: null };
      if (version !== undefined && Number(version) === user.sessionVersion && user.email) return { userId: user.id, account: { email: user.email, name: user.name } };
    }
  }
  const user = await db.user.create({ data: {} });
  return { userId: user.id, account: null, setCookie: sessionCookieFor({ id: user.id, passwordHash: null, sessionVersion: 0 }) };
}

/** JSON response that also carries the new-guest cookie when there is one. */
export function jsonWithIdentity(identity: Identity, body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "no-store");
  if (identity.setCookie) headers.append("Set-Cookie", identity.setCookie);
  return Response.json(body, { ...init, headers });
}
