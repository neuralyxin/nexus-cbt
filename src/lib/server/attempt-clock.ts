import { db } from "./db";

// The device clock is for display; the server is the authority on when a timed test ends. A hidden
// browser tab (or a phone that switched apps) can delay the client's auto-submit, so any server access
// to an overdue attempt closes it instead.

/** Time after the deadline in which the last answers from a slow connection are still accepted. */
export const GRACE_MS = 120_000;

export function deadlineOf(startedAt: Date | null, durationSec: number | null): number | null {
  return startedAt && durationSec ? startedAt.getTime() + durationSec * 1000 : null;
}

/** Closes the attempt if its deadline plus grace has passed. Returns true when it is (now) submitted. */
export async function finalizeIfExpired(attempt: { id: string; status: "in_progress" | "submitted"; startedAt: Date | null; test: { durationSec: number | null } }): Promise<boolean> {
  if (attempt.status === "submitted") return true;
  const deadline = deadlineOf(attempt.startedAt, attempt.test.durationSec);
  if (deadline === null || Date.now() <= deadline + GRACE_MS) return false;
  // Recorded as submitted at the deadline, not at whenever the student came back.
  await db.attempt.updateMany({ where: { id: attempt.id, status: "in_progress" }, data: { status: "submitted", submittedAt: new Date(deadline) } });
  return true;
}
