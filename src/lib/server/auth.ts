import { Prisma } from "@prisma/client";
import { db } from "./db";
import { sessionCookieFor, type Identity } from "./identity";
import { clearRateLimit, consumeRateLimit } from "./durable-limiter";
import { burnTime, hashPassword, PASSWORD_MAX, PASSWORD_MIN, verifyPassword } from "./password";

export class AuthError extends Error {
  constructor(
    public readonly code: "invalid_email" | "weak_password" | "email_taken" | "bad_credentials" | "locked" | "already_signed_in" | "not_signed_in" | "wrong_password" | "invalid_name",
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function checkEmail(email: string): void {
  if (email.length > 254 || !EMAIL.test(email)) throw new AuthError("invalid_email", "Enter a valid email address.", 400);
}

export function checkPassword(pw: string): void {
  if (pw.length < PASSWORD_MIN) throw new AuthError("weak_password", `Use at least ${PASSWORD_MIN} characters.`, 400);
  if (pw.length > PASSWORD_MAX) throw new AuthError("weak_password", `Use at most ${PASSWORD_MAX} characters.`, 400);
  // The one rule that stops the worst choices without making students invent symbols.
  if (/^(.)\1+$/.test(pw) || ["password", "12345678", "123456789", "qwertyui", "iloveyou", "abcd1234"].includes(pw.toLowerCase())) throw new AuthError("weak_password", "That password is too easy to guess.", 400);
}

const LOGIN_WINDOW_MS = 10 * 60_000;

/** Creates an account by CLAIMING the visitor's current guest user, so the tests they've already taken are kept. */
export async function signUp(identity: Identity, input: { email: string; password: string; name?: string }): Promise<{ cookie: string; email: string }> {
  if (identity.account) throw new AuthError("already_signed_in", "You're already signed in.", 409);
  const email = normaliseEmail(input.email);
  checkEmail(email);
  checkPassword(input.password);
  const name = input.name?.trim() || null;
  if (name && name.length > 60) throw new AuthError("invalid_name", "Keep the name under 60 characters.", 400);

  const passwordHash = await hashPassword(input.password);
  try {
    const user = await db.user.update({ where: { id: identity.userId }, data: { email, name, passwordHash }, select: { id: true, passwordHash: true, sessionVersion: true } });
    return { cookie: sessionCookieFor(user), email };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new AuthError("email_taken", "That email already has an account. Try signing in instead.", 409);
    throw err;
  }
}

/** Moves everything a guest did on this device into the account they just signed in to, then retires the guest. */
async function mergeGuestInto(guestId: string, accountId: string): Promise<boolean> {
  const guest = await db.user.findUnique({ where: { id: guestId }, select: { passwordHash: true, email: true } });
  // Only a pure guest is merged; moving data out of someone else's account would be an exploit.
  if (!guest || guest.passwordHash || guest.email || guestId === accountId) return false;

  const mine = await db.flag.findMany({ where: { userId: accountId }, select: { questionId: true, reason: true } });
  await db.$transaction([
    // Reports are unique per student, question and reason; drop the guest's duplicates before moving the rest.
    ...(mine.length > 0 ? [db.flag.deleteMany({ where: { userId: guestId, OR: mine.map((f) => ({ questionId: f.questionId, reason: f.reason })) } })] : []),
    db.test.updateMany({ where: { userId: guestId }, data: { userId: accountId } }),
    db.attempt.updateMany({ where: { userId: guestId }, data: { userId: accountId } }),
    db.insight.updateMany({ where: { userId: guestId }, data: { userId: accountId } }),
    db.flag.updateMany({ where: { userId: guestId }, data: { userId: accountId } }),
    db.usageLog.updateMany({ where: { userId: guestId }, data: { userId: accountId } }),
    db.user.delete({ where: { id: guestId } }),
  ]);
  return true;
}

export async function signIn(identity: Identity, input: { email: string; password: string; ip: string }): Promise<{ cookie: string; merged: boolean }> {
  const email = normaliseEmail(input.email);
  const accountKey = `${input.ip}|${email}`;
  const [accountAllowed, addressAllowed] = await Promise.all([
    consumeRateLimit("login-account", accountKey, 5, LOGIN_WINDOW_MS),
    consumeRateLimit("login-address", input.ip, 30, LOGIN_WINDOW_MS),
  ]);
  if (!accountAllowed || !addressAllowed) throw new AuthError("locked", "Too many attempts. Please wait ten minutes and try again.", 429);

  const user = EMAIL.test(email) ? await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, sessionVersion: true } }) : null;
  // One generic failure for "no such email" and "wrong password", and the same amount of work for both.
  const ok = user?.passwordHash ? await verifyPassword(input.password, user.passwordHash) : (await burnTime(input.password), false);
  if (!ok || !user) {
    throw new AuthError("bad_credentials", "That email and password don't match.", 401);
  }
  await clearRateLimit("login-account", accountKey);

  const merged = identity.account ? false : await mergeGuestInto(identity.userId, user.id);
  return { cookie: sessionCookieFor(user), merged };
}

export async function changePassword(identity: Identity, input: { current: string; next: string }): Promise<{ cookie: string }> {
  if (!identity.account) throw new AuthError("not_signed_in", "Sign in first.", 401);
  checkPassword(input.next);
  const user = await db.user.findUnique({ where: { id: identity.userId }, select: { passwordHash: true } });
  if (!user?.passwordHash || !(await verifyPassword(input.current, user.passwordHash))) throw new AuthError("wrong_password", "Your current password isn't right.", 403);
  // Bumping the version makes every other device's cookie invalid; this one gets a fresh cookie.
  const updated = await db.user.update({ where: { id: identity.userId }, data: { passwordHash: await hashPassword(input.next), sessionVersion: { increment: 1 } }, select: { id: true, passwordHash: true, sessionVersion: true } });
  return { cookie: sessionCookieFor(updated) };
}
