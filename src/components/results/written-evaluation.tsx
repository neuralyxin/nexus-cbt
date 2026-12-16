"use client";

import { useState } from "react";
import { RichText } from "@/components/math/rich-text";
import { Bi, T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { AlertIcon, CheckIcon, MinusIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { EvaluationView } from "@/lib/evaluation-types";
import { useLang } from "@/lib/i18n/use-lang";
import type { ReviewItem } from "./types";

type Busy = null | "transcribe" | "grade" | "recheck";

/** Icon and label carry the status; the explanatory note stays in the neutral colour so long text stays readable. */
function Flag({ ok, label, note }: { ok: boolean | null; label: React.ReactNode; note?: React.ReactNode }) {
  const tone = ok === true ? "text-correct" : ok === false ? "text-incorrect" : "text-secondary";
  return (
    <span className="flex items-start gap-1.5">
      <span className={cn("mt-1 shrink-0", tone)}>{ok === true ? <CheckIcon size={14} /> : ok === false ? <AlertIcon size={14} /> : <MinusIcon size={14} />}</span>
      <span>
        <span className={cn("font-medium", tone)}>{label}</span>
        {note ? <span className="text-secondary">: {note}</span> : null}
      </span>
    </span>
  );
}

export function WrittenEvaluation({ item, attemptId, onChanged }: { item: ReviewItem; attemptId: string; onChanged: () => void }) {
  const { str } = useLang();
  const [ev, setEv] = useState<EvaluationView | null>(item.evaluation);
  const [draft, setDraft] = useState(item.evaluation?.transcript ?? "");
  const [editing, setEditing] = useState(item.evaluation?.status === "transcribed");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  const base = `/api/attempts/${attemptId}/written/${item.questionId}`;

  async function call(kind: Exclude<Busy, null>, path: string, body?: unknown): Promise<{ evaluation?: EvaluationView; error?: string } | null> {
    setBusy(kind);
    setError(null);
    try {
      const res = await fetch(`${base}/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const json = (await res.json().catch(() => ({}))) as { evaluation?: EvaluationView; error?: string };
      if (!res.ok) {
        setError(json.error ?? "internal");
        return null;
      }
      return json;
    } catch {
      setError("network");
      return null;
    } finally {
      setBusy(null);
    }
  }

  const start = async () => {
    const r = await call("transcribe", "transcribe");
    if (r?.evaluation) {
      setEv(r.evaluation);
      setDraft(r.evaluation.transcript);
      setEditing(r.evaluation.status === "transcribed");
    }
  };

  const grade = async () => {
    const r = await call("grade", "grade", { transcript: draft });
    if (r?.evaluation) {
      setEv(r.evaluation);
      setEditing(false);
      onChanged();
    }
  };

  const recheck = async () => {
    const r = await call("recheck", "recheck");
    if (r) setEv((e) => (e ? { ...e, recheck: "requested" } : e));
  };

  const errorText = error ? <T k={`ev.err.${["limit", "empty", "llm", "network", "too_long", "not_found"].includes(error) ? error : "generic"}`} /> : null;

  // ---- not started ----
  if (!ev) {
    return (
      <div className="rounded-xl border border-border-strong bg-surface-raised p-3">
        <p className="text-xs text-secondary"><T k="ev.intro" /></p>
        <Button variant="primary" onClick={() => void start()} disabled={busy !== null} className="mt-2">
          <T k={busy === "transcribe" ? "ev.reading" : "ev.start"} />
        </Button>
        {error ? <p role="alert" className="mt-2 text-sm text-incorrect">{errorText}</p> : null}
      </div>
    );
  }

  // ---- review the text before grading ----
  if (editing || ev.status === "transcribed") {
    return (
      <div className="space-y-3 rounded-xl border border-border-strong bg-surface-raised p-3">
        <div>
          <label htmlFor={`tx-${item.questionId}`} className="mb-1 block text-sm font-medium text-primary"><T k="ev.checkTitle" /></label>
          <p className="mb-2 text-xs text-secondary"><T k={ev.transcriptSource === "typed" ? "ev.checkTyped" : "ev.checkPhoto"} /></p>
          <textarea id={`tx-${item.questionId}`} rows={8} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={8000} className="w-full rounded-xl border border-border-strong bg-surface p-3 text-base text-primary" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => void grade()} disabled={busy !== null || draft.trim().length === 0}>
            <T k={busy === "grade" ? "ev.grading" : "ev.grade"} />
          </Button>
          <span className="text-xs text-muted tabular-nums"><T k="ev.gradesLeft" v={{ n: ev.gradesLeft }} /></span>
        </div>
        {error ? <p role="alert" className="text-sm text-incorrect">{errorText}</p> : null}
      </div>
    );
  }

  // ---- graded ----
  const conf = ev.confidence ?? "medium";
  return (
    <div className="space-y-4 rounded-xl border border-border-strong bg-surface-raised p-4">
      <div>
        <p className="text-xs font-medium text-secondary"><T k={ev.recheck === "resolved" ? "ev.labelTeacher" : "ev.label"} /></p>
        <p className="mt-1 flex items-baseline gap-2 tabular-nums">
          <span className="text-3xl font-semibold text-primary">{ev.marks}</span>
          <span className="text-xl text-secondary">/ {ev.maxMarks}</span>
          <span className="ml-2 rounded-full border border-border-strong px-2.5 py-0.5 text-xs text-primary"><T k={`ev.conf.${conf}`} inline /></span>
        </p>
        <p className="mt-1 text-xs text-muted"><T k={ev.recheck === "resolved" ? "ev.disclaimerTeacher" : "ev.disclaimer"} /></p>
      </div>

      <div role="region" aria-label={str("ev.stepsRegion")} tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[480px] border-collapse text-left text-sm">
          <caption className="sr-only">{str("ev.stepsCaption")}</caption>
          <thead className="bg-surface text-xs text-secondary">
            <tr><th scope="col" className="px-3 py-2 font-medium"><T k="ev.col.step" /></th><th scope="col" className="px-3 py-2 font-medium"><T k="ev.col.marks" /></th><th scope="col" className="px-3 py-2 font-medium"><T k="ev.col.evidence" /></th></tr>
          </thead>
          <tbody>
            {ev.steps.map((s) => (
              <tr key={s.index} className="border-t border-border align-top">
                <th scope="row" className="px-3 py-2 font-normal text-primary"><Bi text={s.step} />{s.comment ? <span className="mt-1 block text-xs text-secondary"><Bi text={s.comment} /></span> : null}</th>
                <td className="px-3 py-2 tabular-nums"><Flag ok={s.awarded === s.maxMarks ? true : s.awarded === 0 ? false : null} label={`${s.awarded}/${s.maxMarks}`} /></td>
                <td className="px-3 py-2 text-xs text-secondary"><RichText text={s.evidence} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {ev.missing.length > 0 ? (
        <p className="text-sm text-secondary"><T k="ev.missing" v={{ steps: ev.missing.map((i) => i + 1).join(", ") }} /></p>
      ) : null}

      {ev.presentation ? (
        <div>
          <p className="mb-1 text-sm font-medium text-primary"><T k="ev.presentation" /></p>
          <ul className="space-y-1 text-sm">
            <li><Flag ok={ev.presentation.units.ok} label={<T k="ev.p.units" inline />} note={<Bi text={ev.presentation.units.note} inline />} /></li>
            <li><Flag ok={ev.presentation.finalAnswer.stated} label={<T k="ev.p.final" inline />} note={<Bi text={ev.presentation.finalAnswer.note} inline />} /></li>
            <li><Flag ok={ev.presentation.diagram.ok} label={<T k="ev.p.diagram" inline />} note={<Bi text={ev.presentation.diagram.note} inline />} /></li>
            <li><Flag ok={ev.presentation.highlighted.ok} label={<T k="ev.p.highlight" inline />} note={<Bi text={ev.presentation.highlighted.note} inline />} /></li>
          </ul>
        </div>
      ) : null}

      {ev.feedback ? <p className="text-sm text-primary"><Bi text={ev.feedback} /></p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => { setEditing(true); setDraft(ev.transcript); }} disabled={ev.gradesLeft === 0 || busy !== null || ev.recheck === "resolved"}>
          <T k="ev.editAgain" v={{ n: ev.gradesLeft }} />
        </Button>
        <Button variant="ghost" onClick={() => void recheck()} disabled={ev.recheck !== "none" || busy !== null}>
          <T k={ev.recheck === "none" ? "ev.recheck" : ev.recheck === "requested" ? "ev.rechecked" : "ev.recheckedDone"} />
        </Button>
      </div>
      {error ? <p role="alert" className="text-sm text-incorrect">{errorText}</p> : null}
    </div>
  );
}
