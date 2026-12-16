"use client";

import { useEffect, useRef } from "react";
import { T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/use-lang";

export interface SubmitSummary {
  total: number;
  answered: number;
  /** 1-based question numbers */
  unanswered: number[];
  marked: number[];
}

interface Props {
  open: boolean;
  summary: SubmitSummary;
  status: "idle" | "sending" | "offline" | "error";
  onCancel: () => void;
  onConfirm: () => void;
  onJump: (index: number) => void;
}

function NumberList({ numbers, onJump }: { numbers: number[]; onJump: (n: number) => void }) {
  const { str } = useLang();
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {numbers.map((n) => (
        <li key={n}>
          <button type="button" onClick={() => onJump(n - 1)} aria-label={str("t.goToQuestion", { n })} className="min-h-11 min-w-11 rounded-xl border border-border-strong bg-surface-raised px-3 text-sm tabular-nums text-primary hover:bg-surface-hover">
            {n}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Native <dialog>: focus is trapped and Escape closes it without extra libraries. */
export function SubmitDialog({ open, summary, status, onCancel, onConfirm, onJump }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (status !== "sending") onCancel();
      }}
      aria-labelledby="submit-title"
      className="m-auto w-[min(92vw,34rem)] rounded-2xl border border-border-strong bg-surface p-0 text-primary backdrop:bg-black/60"
    >
      <div className="max-h-[85dvh] space-y-4 overflow-y-auto p-5 md:p-6">
        <h2 id="submit-title" className="text-xl font-semibold">
          <T k="t.submit.title" />
        </h2>
        <p className="text-sm tabular-nums text-secondary">
          <T k="t.submit.summary" v={{ answered: summary.answered, total: summary.total }} />
        </p>

        {summary.unanswered.length > 0 ? (
          <section>
            <h3 className="text-base font-semibold text-primary">
              <T k="t.submit.unanswered" v={{ count: summary.unanswered.length }} />
            </h3>
            <NumberList numbers={summary.unanswered} onJump={(i) => { onCancel(); onJump(i); }} />
          </section>
        ) : null}

        {summary.marked.length > 0 ? (
          <section>
            <h3 className="text-base font-semibold text-primary">
              <T k="t.submit.marked" v={{ count: summary.marked.length }} />
            </h3>
            <NumberList numbers={summary.marked} onJump={(i) => { onCancel(); onJump(i); }} />
          </section>
        ) : null}

        {summary.unanswered.length === 0 && summary.marked.length === 0 ? (
          <p className="text-sm text-correct"><T k="t.submit.allGood" /></p>
        ) : null}

        <p className="text-sm text-secondary"><T k="t.submit.final" /></p>

        <div role="status" aria-live="polite" className="min-h-[1.5rem] text-sm">
          {status === "sending" ? <span className="text-secondary"><T k="t.submit.sending" /></span> : null}
          {status === "offline" ? <span className="text-primary"><T k="t.submit.offline" /></span> : null}
          {status === "error" ? <span className="text-incorrect"><T k="t.submit.error" /></span> : null}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={status === "sending" || status === "offline"}>
            <T k="t.submit.keep" />
          </Button>
          <Button variant="primary" onClick={onConfirm} disabled={status === "sending" || status === "offline"}>
            <T k="t.submit.confirm" />
          </Button>
        </div>
      </div>
    </dialog>
  );
}
