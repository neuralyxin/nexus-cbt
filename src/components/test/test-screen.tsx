"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LanguageToggle } from "@/components/dashboard/language-toggle";
import { Bi, T } from "@/components/ui/bi";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertIcon, CheckIcon, ClockIcon, RetryIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/states";
import { EXAM_PATTERNS } from "@/data/exam-patterns";
import { useLang } from "@/lib/i18n/use-lang";
import { hasResponse, stateOf, type ResponseValue } from "@/lib/offline/attempt-types";
import { useAttempt, type SyncState } from "@/lib/offline/use-attempt";
import type { ExamTarget } from "@/lib/types";
import { Palette } from "./palette";
import { QuestionView } from "./question-view";
import { SubmitDialog, type SubmitSummary } from "./submit-dialog";

const LOW_TIME_MS = 5 * 60_000;

function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Own component so the once-a-second tick re-renders only the clock, not the whole question. */
function Countdown({ endsAt, skew, onExpire }: { endsAt: number; skew: number; onExpire: () => void }) {
  const [left, setLeft] = useState(() => endsAt - (Date.now() + skew));
  const expired = useRef(false);

  useEffect(() => {
    const tick = () => {
      const l = endsAt - (Date.now() + skew);
      setLeft(l);
      if (l <= 0 && !expired.current) {
        expired.current = true;
        onExpire();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [endsAt, skew, onExpire]);

  const low = left <= LOW_TIME_MS;
  return (
    <div className="flex items-center gap-2" aria-label={undefined}>
      <ClockIcon size={20} className={low ? "text-warn" : "text-secondary"} />
      {/* Hidden from the screen reader's per-second churn; the status line below announces thresholds once. */}
      <span aria-hidden="true" className={`text-xl font-semibold tabular-nums ${low ? "text-warn" : "text-primary"}`}>
        {formatClock(left)}
      </span>
      <span className="sr-only">
        <T k="t.timeLeft" v={{ time: formatClock(left) }} />
      </span>
      <span role="status" className="text-sm text-warn">
        {low && left > 0 ? <T k="t.fiveMinutes" /> : null}
      </span>
    </div>
  );
}

function SyncBadge({ state }: { state: SyncState }) {
  const map: Record<SyncState, { icon: React.ReactNode; key: string; tone: string }> = {
    saved: { icon: <CheckIcon size={16} />, key: "t.sync.saved", tone: "text-secondary" },
    saving: { icon: <RetryIcon size={16} />, key: "t.sync.saving", tone: "text-secondary" },
    offline: { icon: <AlertIcon size={16} />, key: "t.sync.offline", tone: "text-primary" },
    error: { icon: <AlertIcon size={16} />, key: "t.sync.error", tone: "text-primary" },
  };
  const s = map[state];
  return (
    <p role="status" className={`flex items-center gap-1.5 text-xs ${s.tone}`}>
      {s.icon}
      <T k={s.key} inline />
    </p>
  );
}

export function TestScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const { str } = useLang();
  const { phase, attempt, sync, conflict, resolveConflict, goTo, patchAnswer, tick, submit } = useAttempt(attemptId);
  const [dialog, setDialog] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<"idle" | "sending" | "offline" | "error">("idle");
  const [showKeys, setShowKeys] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const heading = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (conflict) {
      setDialog(false);
      setSubmitStatus("idle");
      setPaletteOpen(false);
    }
  }, [conflict]);

  const questions = attempt?.snapshot.questions ?? [];
  const index = attempt?.currentIndex ?? 0;
  const q = questions[index];
  const states = useMemo(() => questions.map((x) => stateOf(attempt?.answers[x.id])), [questions, attempt?.answers]);

  // Mark the opening question as visited the first time the screen is ready.
  const opened = useRef(false);
  useEffect(() => {
    if (phase === "ready" && attempt && !attempt.submitted && !opened.current) {
      opened.current = true;
      goTo(attempt.currentIndex);
    }
  }, [phase, attempt, goTo]);

  // One second of reading time for the open question.
  useEffect(() => {
    if (!q) return;
    const id = window.setInterval(() => tick(q.id), 1000);
    return () => window.clearInterval(id);
  }, [q, tick]);

  // Once the server has the submission, leave the test.
  useEffect(() => {
    if (!attempt?.submitted) return;
    try {
      window.localStorage.removeItem("nexus.active.v1");
    } catch {
      // ignore
    }
    router.replace(`/attempts/${attemptId}/results`);
  }, [attempt?.submitted, attemptId, router]);

  const summary: SubmitSummary = useMemo(() => {
    const unanswered: number[] = [];
    const marked: number[] = [];
    questions.forEach((x, i) => {
      const rec = attempt?.answers[x.id];
      if (!hasResponse(rec?.response ?? null)) unanswered.push(i + 1);
      if (rec?.marked) marked.push(i + 1);
    });
    return { total: questions.length, answered: questions.length - unanswered.length, unanswered, marked };
  }, [questions, attempt?.answers]);

  const doSubmit = useCallback(async () => {
    setSubmitStatus("sending");
    const result = await submit();
    // "submitted" navigates via the effect above; otherwise report why we're still here.
    setSubmitStatus(result === "submitted" ? "sending" : result);
  }, [submit]);

  const onExpire = useCallback(() => {
    setDialog(true);
    void doSubmit();
  }, [doSubmit]);

  const move = useCallback(
    (to: number) => {
      goTo(to);
      heading.current?.scrollIntoView({ block: "start" });
    },
    [goTo],
  );

  const respond = useCallback(
    (r: ResponseValue | null) => {
      if (q) patchAnswer(q.id, (rec) => ({ ...rec, visited: true, response: r }));
    },
    [q, patchAnswer],
  );

  const toggleMark = useCallback(() => {
    if (q) patchAnswer(q.id, (rec) => ({ ...rec, visited: true, marked: !rec.marked }));
  }, [q, patchAnswer]);

  // Keyboard shortcuts: 1-4 / A-D choose, N next, P previous, M mark. Ignored while typing an answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || dialog || !q || attempt?.submitted) return;
      const el = e.target;
      if (el instanceof Element && el.closest("textarea, select, [contenteditable='true'], input:not([type=radio]):not([type=checkbox]):not([type=range])")) return;
      const key = e.key.toLowerCase();
      const optionIndex = "1234".includes(key) && key.length === 1 ? Number(key) - 1 : "abcd".includes(key) && key.length === 1 ? key.charCodeAt(0) - 97 : -1;
      if (optionIndex >= 0 && q.options?.[optionIndex]) {
        e.preventDefault();
        const id = q.options[optionIndex].id;
        const cur = attempt?.answers[q.id]?.response;
        const ids = cur?.kind === "options" ? cur.ids : [];
        respond({ kind: "options", ids: q.type === "mcq_multi" ? (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].sort()) : [id] });
      } else if (key === "n") move(index + 1);
      else if (key === "p") move(index - 1);
      else if (key === "m") toggleMark();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, index, attempt, dialog, move, respond, toggleMark]);

  // Keep the dashboard's "Continue" card current without a request.
  useEffect(() => {
    if (!attempt || attempt.submitted) return;
    try {
      window.localStorage.setItem("nexus.active.v1", JSON.stringify({ id: attemptId, answered: summary.answered, total: summary.total, pattern: attempt.snapshot.pattern }));
    } catch {
      // ignore
    }
  }, [attempt, attemptId, summary.answered, summary.total]);

  if (phase === "loading") {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8" aria-busy="true">
        <p className="sr-only" role="status"><T k="t.loading" /></p>
        <Skeleton className="mb-4 h-14 w-full" />
        <Skeleton className="h-96 w-full" />
      </main>
    );
  }

  if (phase === "not_found" || phase === "error" || !attempt || !q) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <Card as="div" className="space-y-4">
          <h1 className="text-xl font-semibold text-primary"><T k={phase === "not_found" ? "t.notFound" : "t.loadError"} /></h1>
          <p className="text-secondary"><T k={phase === "not_found" ? "t.notFoundBody" : "t.loadErrorBody"} /></p>
          <div className="flex gap-2">
            {phase === "error" ? <Button variant="primary" onClick={() => window.location.reload()}><T k="error.retry" /></Button> : null}
            <ButtonLink variant="secondary" href="/"><Bi text={{ en: "Dashboard", hi: "डैशबोर्ड" }} inline /></ButtonLink>
          </div>
        </Card>
      </main>
    );
  }

  const duration = attempt.snapshot.durationSec;
  const endsAt = duration && attempt.startedAt ? attempt.startedAt + duration * 1000 : null;
  const pattern = EXAM_PATTERNS[attempt.snapshot.pattern as ExamTarget];
  const last = index === questions.length - 1;
  const record = attempt.answers[q.id];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 md:px-6">
          <div className="min-w-0">
            <p className="text-xs text-muted"><Bi text={pattern?.label ?? { en: "Test", hi: "टेस्ट" }} inline /></p>
            {endsAt ? <Countdown endsAt={endsAt} skew={attempt.skew} onExpire={onExpire} /> : <p className="flex items-center gap-2 text-sm text-secondary"><ClockIcon size={18} /><T k={duration ? "t.clockNotStarted" : "t.untimed"} /></p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SyncBadge state={sync} />
            <LanguageToggle />
            <Button variant="primary" disabled={conflict} onClick={() => setDialog(true)}>
              <T k="t.submit.button" />
            </Button>
          </div>
        </div>
        {conflict ? (
          <div role="alert" className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 border-t border-border px-4 py-3 text-sm md:px-6">
            <p className="flex-1 text-primary"><Bi text={{ en: "This test changed on another device. Choose which answers to keep before continuing.", hi: "यह टेस्ट दूसरे डिवाइस पर बदला गया है। आगे बढ़ने से पहले चुनें कि कौन से उत्तर रखने हैं।" }} /></p>
            <Button variant="secondary" onClick={() => resolveConflict("server")}><Bi text={{ en: "Keep other device", hi: "दूसरे डिवाइस के उत्तर रखें" }} inline /></Button>
            <Button variant="primary" onClick={() => resolveConflict("device")}><Bi text={{ en: "Keep this device", hi: "इस डिवाइस के उत्तर रखें" }} inline /></Button>
          </div>
        ) : null}
      </header>

      <div inert={conflict} className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 pb-28 md:px-6 lg:grid-cols-[1fr_300px] lg:pb-6">
        <main id="main" className="min-w-0">
          <div ref={heading} />
          <Card as="div" className="space-y-6">
            <QuestionView key={q.id} attemptId={attemptId} question={q} index={index} total={questions.length} record={record} onResponse={respond} />
          </Card>

          <details open={showKeys} onToggle={(e) => setShowKeys((e.target as HTMLDetailsElement).open)} className="mt-4 text-sm text-secondary">
            <summary className="inline-flex min-h-11 cursor-pointer items-center"><T k="t.shortcuts" /></summary>
            <ul className="mt-1 grid gap-1 sm:grid-cols-2">
              <li><kbd className="rounded border border-border px-1.5">1</kbd>–<kbd className="rounded border border-border px-1.5">4</kbd> / <kbd className="rounded border border-border px-1.5">A</kbd>–<kbd className="rounded border border-border px-1.5">D</kbd> <T k="t.key.choose" inline /></li>
              <li><kbd className="rounded border border-border px-1.5">N</kbd> <T k="t.key.next" inline /></li>
              <li><kbd className="rounded border border-border px-1.5">P</kbd> <T k="t.key.prev" inline /></li>
              <li><kbd className="rounded border border-border px-1.5">M</kbd> <T k="t.key.mark" inline /></li>
            </ul>
          </details>
        </main>

        <aside className="hidden lg:block">
          <Card as="div" className="sticky top-24">
            <Palette states={states} current={index} onJump={move} />
          </Card>
        </aside>
      </div>

      {/* Mobile: question buttons stay under the thumb; the palette opens as a sheet. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-4 py-2 lg:static lg:border-0 lg:bg-transparent lg:px-0 lg:py-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 lg:px-6 lg:pb-6">
          <Button variant="secondary" onClick={() => move(index - 1)} disabled={index === 0}><T k="t.prev" /></Button>
          <Button variant="secondary" aria-pressed={!!record?.marked} onClick={() => { toggleMark(); }} className={record?.marked ? "border-review" : ""}>
            <T k={record?.marked ? "t.unmark" : "t.mark"} />
          </Button>
          <Button variant="ghost" onClick={() => respond(null)} disabled={!hasResponse(record?.response ?? null)}><T k="t.clear" /></Button>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" className="lg:hidden" onClick={() => setPaletteOpen(true)}><T k="t.paletteOpen" /></Button>
            {last ? (
              <Button variant="primary" disabled={conflict} onClick={() => setDialog(true)}><T k="t.submit.button" /></Button>
            ) : (
              <Button variant="primary" onClick={() => move(index + 1)}><T k="t.saveNext" /></Button>
            )}
          </div>
        </div>
      </div>

      <PaletteSheet open={paletteOpen} onClose={() => setPaletteOpen(false)}>
        <Palette states={states} current={index} onJump={(i) => { setPaletteOpen(false); move(i); }} />
      </PaletteSheet>

      <SubmitDialog
        open={dialog && !conflict}
        summary={summary}
        status={submitStatus}
        onCancel={() => { setDialog(false); setSubmitStatus("idle"); }}
        onConfirm={doSubmit}
        onJump={move}
      />
      <span className="sr-only">{str("t.pageTitle")}</span>
    </div>
  );
}

/** Native <dialog> as a bottom sheet for the palette on small screens. */
function PaletteSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-label="Question palette" className="m-0 mt-auto w-full max-w-none rounded-t-2xl border border-border-strong bg-surface p-0 text-primary backdrop:bg-black/60">
      <div className="max-h-[75dvh] space-y-4 overflow-y-auto p-5">
        {children}
        <Button variant="secondary" onClick={onClose} className="w-full"><T k="t.close" /></Button>
      </div>
    </dialog>
  );
}
