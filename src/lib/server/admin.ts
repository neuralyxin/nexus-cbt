import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { env } from "./env";
import { clearRateLimit, consumeRateLimit } from "./durable-limiter";

// The admin panel is gated by a single secret (ADMIN_TOKEN). With no token configured it is switched off
// entirely, so a forgotten setting can never leave it open.

const COOKIE = "nexus_admin";
const SESSION_MS = 8 * 60 * 60 * 1000;
/** Attributes admin-triggered LLM spend (PYQ explanations, translations) without hitting a student's daily cap. */
export const ADMIN_USER_ID = "system-admin";

const sign = (payload: string) => createHmac("sha256", env().SESSION_SECRET).update(`admin|${payload}`).digest("base64url");

export function adminEnabled(): boolean {
  return Boolean(env().ADMIN_TOKEN);
}

export function tokenMatches(input: string): boolean {
  const expected = env().ADMIN_TOKEN;
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sessionCookie(): string {
  const exp = String(Date.now() + SESSION_MS);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MS / 1000}${secure}`;
}

export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

export function isAdmin(req: Request): boolean {
  if (!adminEnabled()) return false;
  const raw = (req.headers.get("cookie") ?? "").split(";").map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE}=`));
  const value = raw?.slice(COOKIE.length + 1);
  if (!value) return false;
  const dot = value.lastIndexOf(".");
  const exp = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(exp));
  return dot > 0 && given.length === expected.length && timingSafeEqual(given, expected) && Number(exp) > Date.now();
}

/** Returns a 401/404 response when the caller is not an admin, otherwise null. */
export function requireAdmin(req: Request): Response | null {
  if (!adminEnabled()) return Response.json({ error: "admin_disabled" }, { status: 404 });
  return isAdmin(req) ? null : Response.json({ error: "unauthorized" }, { status: 401 });
}

/** Admin LLM calls are billed to a fixed system user, created on first use. */
export async function ensureAdminUser(): Promise<string> {
  await db.user.upsert({ where: { id: ADMIN_USER_ID }, create: { id: ADMIN_USER_ID }, update: {} });
  return ADMIN_USER_ID;
}

// Crude brute-force brake: five failed logins from one address locks it out for ten minutes.
export function loginAllowed(ip: string): Promise<boolean> {
  return consumeRateLimit("admin-login", ip, 5, 10 * 60_000);
}
export async function noteLogin(ip: string, ok: boolean): Promise<void> {
  if (ok) await clearRateLimit("admin-login", ip);
}
