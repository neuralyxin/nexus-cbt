"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicQuestion } from "@/lib/question-schema";
import { emptyRecord, hasResponse, stateOf, type AnswerRecord, type LocalAttempt, type ResponseValue } from "./attempt-types";
import { syncPhotos } from "./photos";
import { idbDelete, idbGet, idbPut } from "./idb";

export type Phase = "loading" | "ready" | "not_found" | "error";
export type SyncState = "saved" | "saving" | "offline" | "error";

interface ServerAttempt {
  status: "in_progress" | "submitted";
  version: number;
  currentIndex: number;
  startedAt: number | null;
  serverNow: number;
  durationSec: number | null;
  pattern: string;
  config: unknown;
  questions: PublicQuestion[];
  answers: Array<{ questionId: string; response: ResponseValue | null; state: string; timeSpentSec: number }>;
}

interface ConflictSnapshot {
  version: number;
  currentIndex: number;
  answers: ServerAttempt["answers"];
}

const SYNC_DEBOUNCE_MS = 1200;
const MAX_BACKOFF_MS = 30_000;
const TIME_PERSIST_MS = 15_000;

function fromServer(a: ServerAttempt["answers"][number]): AnswerRecord {
  return {
    response: a.response,
    visited: a.state !== "not_visited",
    marked: a.state === "marked" || a.state === "answered_marked",
    timeSpentSec: a.timeSpentSec,
    updatedAt: 0,
  };
}

/**
 * Owns one test attempt. Rule: every interaction is written to IndexedDB first, then synced to the
 * server in the background with retry. The server copy is a backup; the device copy is authoritative
 * until the server confirms it, so a dropped connection never loses an answer.
 */
export function useAttempt(attemptId: string) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [attempt, setAttempt] = useState<LocalAttempt | null>(null);
  const [sync, setSync] = useState<SyncState>("saved");
  const [conflict, setConflict] = useState<ConflictSnapshot | null>(null);
  const conflictRef = useRef<ConflictSnapshot | null>(null);
  const ref = useRef<LocalAttempt | null>(null);
  const inFlight = useRef(false);
  const queued = useRef(false);
  const backoff = useRef(0);
  const timer = useRef<number | null>(null);
  const submitting = useRef(false);

  const persist = useCallback((next: LocalAttempt) => {
    void idbPut("attempts", next);
  }, []);

  const commit = useCallback(
    (next: LocalAttempt) => {
      ref.current = next;
      setAttempt(next);
      persist(next);
    },
    [persist],
  );

  const flush = useCallback(async (keepalive = false): Promise<boolean> => {
    const cur = ref.current;
    if (!cur || cur.submitted) return true;
    if (conflictRef.current) return false;
    if (cur.dirty.length === 0 && !cur.indexDirty) {
      setSync("saved");
      return true;
    }
    if (inFlight.current) {
      queued.current = true;
      return false;
    }
    inFlight.current = true;
    setSync("saving");

    const sent = new Map(cur.dirty.map((q) => [q, cur.answers[q]?.updatedAt ?? 0]));
    const sentIndex = cur.currentIndex;
    const body = {
      version: cur.version ?? 0,
      currentIndex: sentIndex,
      answers: cur.dirty.map((q) => {
        const r = cur.answers[q] ?? emptyRecord();
        return { questionId: q, response: r.response, state: stateOf(r), timeSpentSec: r.timeSpentSec };
      }),
    };

    let ok = false;
    try {
      const res = await fetch(`/api/attempts/${attemptId}/sync`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive });
      if (res.ok) {
        ok = true;
        const saved = (await res.json()) as { version: number };
        const latest = ref.current;
        if (latest) {
          // Keep ids that changed while the request was in flight; they still need sending.
          const stillDirty = latest.dirty.filter((q) => sent.get(q) === undefined || (latest.answers[q]?.updatedAt ?? 0) !== sent.get(q));
          commit({ ...latest, version: saved.version, dirty: stillDirty, indexDirty: latest.currentIndex !== sentIndex });
        }
        backoff.current = 0;
        setSync("saved");
      } else if (res.status === 409) {
        const body = (await res.json()) as { error?: string; version?: number; currentIndex?: number; answers?: ServerAttempt["answers"] };
        if (body.error === "submitted") {
          const latest = ref.current;
          if (latest) commit({ ...latest, submitted: true });
          setSync("saved");
        } else if (body.error === "version_conflict" && typeof body.version === "number" && typeof body.currentIndex === "number" && Array.isArray(body.answers)) {
          const server: ConflictSnapshot = { version: body.version, currentIndex: body.currentIndex, answers: body.answers };
          const byId = new Map(server.answers.map((a) => [a.questionId, a]));
          const alreadySaved = sentIndex === server.currentIndex && cur.dirty.every((id) => {
            const local = cur.answers[id] ?? emptyRecord();
            const remote = byId.get(id);
            return remote && JSON.stringify(remote.response) === JSON.stringify(local.response) && remote.state === stateOf(local) && remote.timeSpentSec === local.timeSpentSec;
          });
          if (alreadySaved) {
            ok = true;
            const latest = ref.current;
            if (latest) {
              const answers = { ...latest.answers };
              for (const a of server.answers) if (!latest.dirty.includes(a.questionId)) answers[a.questionId] = fromServer(a);
              commit({ ...latest, answers, version: server.version, dirty: latest.dirty.filter((id) => sent.get(id) === undefined || latest.answers[id]?.updatedAt !== sent.get(id)), indexDirty: latest.currentIndex !== sentIndex });
            }
            setSync("saved");
          } else {
            conflictRef.current = server;
            setConflict(server);
            setSync("error");
          }
        } else setSync("error");
      } else if (res.status >= 500 || res.status === 429) {
        setSync("error");
      } else {
        // A 4xx other than 409 won't fix itself by retrying; surface it but keep the local copy.
        setSync("error");
        backoff.current = MAX_BACKOFF_MS;
      }
    } catch {
      setSync("offline");
    } finally {
      inFlight.current = false;
    }

    const after = ref.current;
    const more = !!after && !after.submitted && (after.dirty.length > 0 || after.indexDirty);
    if (!conflictRef.current && (more || queued.current)) {
      queued.current = false;
      scheduleRef.current(ok ? SYNC_DEBOUNCE_MS : Math.min(MAX_BACKOFF_MS, (backoff.current = backoff.current ? backoff.current * 2 : 2000)));
    }
    return ok && !more;
  }, [attemptId, commit]);

  const scheduleRef = useRef<(ms: number) => void>(() => {});
  scheduleRef.current = (ms: number) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), ms);
  };

  // ---- load: device copy first (works offline), then reconcile with the server ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = await idbGet<LocalAttempt>("attempts", attemptId);
      if (local && !cancelled) {
        const restored = { ...local, version: local.version ?? 0 };
        ref.current = restored;
        setAttempt(restored);
        setPhase("ready");
      }

      try {
        const res = await fetch(`/api/attempts/${attemptId}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) return void (local || setPhase("not_found"));
        if (!res.ok) throw new Error(String(res.status));
        const server = (await res.json()) as ServerAttempt;
        const skew = server.serverNow - Date.now();

        // Server fills in anything the device doesn't have; unsynced device answers always win.
        const base = ref.current;
        if (cancelled || (base && base.version > server.version)) return;
        const pending = !!base && (base.dirty.length > 0 || base.indexDirty);
        const changedElsewhere = pending && (base.version ?? 0) !== server.version;
        const serverAnswers = new Map(server.answers.map((a) => [a.questionId, a]));
        const pendingAlreadySaved = changedElsewhere && (!base.indexDirty || base.currentIndex === server.currentIndex) && base.dirty.every((id) => {
          const local = base.answers[id] ?? emptyRecord();
          const remote = serverAnswers.get(id);
          return remote && JSON.stringify(remote.response) === JSON.stringify(local.response) && remote.state === stateOf(local) && remote.timeSpentSec === local.timeSpentSec;
        });
        const hasConflict = changedElsewhere && !pendingAlreadySaved && server.status === "in_progress";
        if (hasConflict) {
          const snapshot: ConflictSnapshot = { version: server.version, currentIndex: server.currentIndex, answers: server.answers };
          conflictRef.current = snapshot;
          setConflict(snapshot);
          setSync("error");
        }
        const answers: Record<string, AnswerRecord> = { ...(base?.answers ?? {}) };
        for (const a of server.answers) {
          if (pendingAlreadySaved || !base?.dirty.includes(a.questionId)) answers[a.questionId] = { ...fromServer(a), updatedAt: answers[a.questionId]?.updatedAt ?? 0 };
        }
        const merged: LocalAttempt = {
          id: attemptId,
          version: hasConflict ? base.version : server.version,
          snapshot: { durationSec: server.durationSec, pattern: server.pattern, config: server.config, questions: server.questions },
          currentIndex: base?.indexDirty && !pendingAlreadySaved ? base.currentIndex : Math.min(server.currentIndex, Math.max(0, server.questions.length - 1)),
          answers,
          dirty: pendingAlreadySaved ? [] : (base?.dirty ?? []),
          indexDirty: pendingAlreadySaved ? false : (base?.indexDirty ?? false),
          startedAt: server.startedAt ?? base?.startedAt ?? null,
          skew,
          submitRequested: base?.submitRequested ?? false,
          submitted: server.status === "submitted",
        };
        commit(merged);
        setPhase("ready");
      } catch {
        // Offline or server hiccup: if we have the device copy, carry on with it.
        if (!ref.current && !cancelled) setPhase("error");
        else setSync("offline");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId, commit]);

  /** The student decides which device's pending changes win after a concurrent edit. */
  const resolveConflict = useCallback((choice: "server" | "device") => {
    const server = conflictRef.current;
    const cur = ref.current;
    if (!server || !cur) return;
    const answers: Record<string, AnswerRecord> = choice === "server" ? {} : { ...cur.answers };
    for (const a of server.answers) {
      if (choice === "server" || !cur.dirty.includes(a.questionId)) answers[a.questionId] = fromServer(a);
    }
    const next: LocalAttempt = {
      ...cur,
      version: server.version,
      answers,
      currentIndex: choice === "server" || !cur.indexDirty ? server.currentIndex : cur.currentIndex,
      dirty: choice === "server" ? [] : cur.dirty,
      indexDirty: choice === "server" ? false : cur.indexDirty,
      submitRequested: false,
    };
    conflictRef.current = null;
    setConflict(null);
    commit(next);
    setSync(choice === "server" ? "saved" : "saving");
    if (choice === "device") scheduleRef.current(0);
  }, [commit]);

  // ---- start the clock once, on first open ----
  const needsBegin = phase === "ready" && !!attempt && attempt.startedAt === null && !attempt.submitted;
  useEffect(() => {
    if (!needsBegin) return;
    let live = true;
    const begin = async () => {
      try {
        const res = await fetch(`/api/attempts/${attemptId}/begin`, { method: "POST" });
        if (!res.ok) return;
        const body = (await res.json()) as { startedAt: number | null; serverNow: number };
        const cur = ref.current;
        if (live && cur && body.startedAt) commit({ ...cur, startedAt: body.startedAt, skew: body.serverNow - Date.now() });
      } catch {
        // retried when the connection returns
      }
    };
    void begin();
    window.addEventListener("online", begin);
    return () => {
      live = false;
      window.removeEventListener("online", begin);
    };
  }, [needsBegin, attemptId, commit]);

  // ---- retry on reconnect; flush as the page is hidden or closed ----
  useEffect(() => {
    const online = () => {
      backoff.current = 0;
      if (ref.current?.submitRequested) void trySubmit();
      else void flush();
    };
    const hide = () => {
      if (document.visibilityState === "hidden") void flush(true);
    };
    const close = () => void flush(true);
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", close);
      if (timer.current) window.clearTimeout(timer.current);
    };
    // trySubmit is defined below and only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush]);

  // ---- public API ----
  const patchAnswer = useCallback(
    (questionId: string, fn: (r: AnswerRecord) => AnswerRecord) => {
      const cur = ref.current;
      if (!cur || cur.submitted || conflictRef.current) return;
      const next = { ...fn(cur.answers[questionId] ?? emptyRecord()), updatedAt: Date.now() };
      commit({ ...cur, answers: { ...cur.answers, [questionId]: next }, dirty: cur.dirty.includes(questionId) ? cur.dirty : [...cur.dirty, questionId] });
      scheduleRef.current(SYNC_DEBOUNCE_MS);
    },
    [commit],
  );

  const goTo = useCallback(
    (index: number) => {
      const cur = ref.current;
      if (!cur || cur.submitted || conflictRef.current) return;
      const i = Math.max(0, Math.min(cur.snapshot.questions.length - 1, index));
      const q = cur.snapshot.questions[i];
      const answers = { ...cur.answers };
      let dirty = cur.dirty;
      if (q && !answers[q.id]?.visited) {
        answers[q.id] = { ...(answers[q.id] ?? emptyRecord()), visited: true, updatedAt: Date.now() };
        dirty = dirty.includes(q.id) ? dirty : [...dirty, q.id];
      }
      commit({ ...cur, currentIndex: i, answers, dirty, indexDirty: true });
      scheduleRef.current(SYNC_DEBOUNCE_MS);
    },
    [commit],
  );

  /** Adds a second of reading time to the open question in memory; persisted with the next change or on a slow tick. */
  const tick = useCallback((questionId: string) => {
    const cur = ref.current;
    const rec = cur?.answers[questionId];
    if (cur && rec && !cur.submitted) rec.timeSpentSec += 1;
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const cur = ref.current;
      const q = cur?.snapshot.questions[cur.currentIndex];
      if (!cur || !q || cur.submitted || !cur.answers[q.id]) return;
      patchAnswer(q.id, (r) => r);
    }, TIME_PERSIST_MS);
    return () => window.clearInterval(id);
  }, [patchAnswer]);

  const trySubmit = useCallback(async (): Promise<"submitted" | "offline" | "error"> => {
    const cur = ref.current;
    if (!cur || cur.submitted) return "submitted";
    if (conflictRef.current || !cur.submitRequested || submitting.current) return "error";
    submitting.current = true;
    try {
      if (!(await flush())) return conflictRef.current ? "error" : "offline";
      if (!(await syncPhotos(attemptId))) return "error";
      const ready = ref.current;
      if (!ready || ready.dirty.length || ready.indexDirty || conflictRef.current) return "error";
      const res = await fetch(`/api/attempts/${attemptId}/submit`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({version: ready.version}),
      });
      if (res.status === 409) {
        const server = await res.json();
        if (server.error === "version_conflict") {
          conflictRef.current = server;
          setConflict(server);
          setSync("error");
        }
      }
      if (!res.ok) return "error";
      const latest = ref.current;
      if (latest) {
        commit({ ...latest, submitted: true });
        void idbDelete("attempts", attemptId);
      }
      return "submitted";
    } catch {
      return "offline";
    } finally {
      submitting.current = false;
    }
  }, [attemptId, commit, flush]);

  // Resume a queued submission after the in-flight save finishes, including after reload.
  useEffect(() => {
    if (!attempt?.submitRequested || attempt.submitted || conflict || sync !== "saved") return;
    const retry = window.setTimeout(() => void trySubmit(), 100);
    return () => window.clearTimeout(retry);
  }, [attempt?.submitRequested, attempt?.submitted, conflict, sync, trySubmit]);

  /** Marks the test for submission and sends it; if offline, it submits automatically on reconnect. */
  const submit = useCallback(async () => {
    const cur = ref.current;
    if (!cur) return "error" as const;
    if (!cur.submitRequested) commit({ ...cur, submitRequested: true });
    return trySubmit();
  }, [commit, trySubmit]);

  const answered = attempt ? Object.values(attempt.answers).filter((r) => hasResponse(r.response)).length : 0;
  return { phase, attempt, sync, conflict: conflict !== null, resolveConflict, answered, goTo, patchAnswer, tick, submit };
}
