"use client";

import * as Accordion from "@radix-ui/react-accordion";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useEffect, useMemo, useRef, useState } from "react";
import { RichBi, RichText } from "@/components/math/rich-text";
import { Bi, T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { SubjectChip } from "@/components/ui/chip";
import { AlertIcon, CheckIcon, ChevronDownIcon, ClockIcon, MinusIcon } from "@/components/ui/icons";
import { getChapter } from "@/data/syllabus";
import { useSyllabusVersion } from "@/components/syllabus-provider";
import { cn } from "@/lib/cn";
import { useLang } from "@/lib/i18n/use-lang";
import { fmtTime, MISTAKE_TYPES, type ReviewItem } from "./types";
import { WrittenEvaluation } from "./written-evaluation";

type Filter = "all" | "wrong" | "skipped" | "marked" | "pending";
const REASONS = ["wrong_answer", "unclear", "wrong_translation", "out_of_syllabus", "other"] as const;

const OUTCOME_STYLE: Record<ReviewItem["outcome"], { text: string; icon: React.ReactNode }> = {
  correct: { text: "text-correct", icon: <CheckIcon size={16} /> },
  incorrect: { text: "text-incorrect", icon: <AlertIcon size={16} /> },
  partial: { text: "text-review", icon: <MinusIcon size={16} /> },
  skipped: { text: "text-skipped", icon: <MinusIcon size={16} /> },
  pending: { text: "text-secondary", icon: <ClockIcon size={16} /> },
};

function matches(item: ReviewItem, f: Filter): boolean {
  if (f === "all") return true;
  if (f === "wrong") return item.outcome === "incorrect" || item.outcome === "partial";
  if (f === "skipped") return item.outcome === "skipped";
  if (f === "marked") return item.marked;
  return item.outcome === "pending";
}

function selectedIds(item: ReviewItem): string[] {
  return item.response?.kind === "options" ? item.response.ids : [];
}

function ReportDialog({ item, attemptId, onClose, onDone }: { item: ReviewItem | null; attemptId: string; onClose: () => void; onDone: (questionId: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { str } = useLang();
  const [reason, setReason] = useState<(typeof REASONS)[number]>("wrong_answer");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (item && !d.open) {
      setState("idle");
      setNote("");
      d.showModal();
    }
    if (!item && d.open) d.close();
  }, [item]);

  const send = async () => {
    if (!item) return;
    setState("sending");
    try {
      const res = await fetch(`/api/questions/${item.questionId}/flag`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ attemptId, reason, note: note.trim() || undefined }) });
      if (!res.ok) throw new Error();
      setState("done");
      onDone(item.questionId);
    } catch {
      setState("error");
    }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="report-title" className="m-auto w-[min(92vw,30rem)] rounded-2xl border border-border-strong bg-surface p-0 text-primary backdrop:bg-black/60">
      <div className="space-y-4 p-5 md:p-6">
        <h2 id="report-title" className="text-xl font-semibold"><T k="res.report.title" /></h2>
        {state === "done" ? (
          <p role="status" className="text-sm text-correct"><T k="res.report.thanks" /></p>
        ) : (
          <>
            <div>
              <label htmlFor="report-reason" className="mb-1 block text-sm text-secondary"><T k="res.report.reason" /></label>
              <select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value as (typeof REASONS)[number])} className="min-h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-base text-primary">
                {REASONS.map((r) => <option key={r} value={r}>{str(`res.report.r.${r}`)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="report-note" className="mb-1 block text-sm text-secondary"><T k="res.report.note" /></label>
              <textarea id="report-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-xl border border-border-strong bg-surface-raised p-3 text-base text-primary" />
            </div>
            {state === "error" ? <p role="alert" className="text-sm text-incorrect"><T k="res.report.error" /></p> : null}
          </>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}><T k={state === "done" ? "t.close" : "res.report.cancel"} /></Button>
          {state !== "done" ? <Button variant="primary" onClick={() => void send()} disabled={state === "sending"}><T k="res.report.send" /></Button> : null}
        </div>
      </div>
    </dialog>
  );
}

function ReviewBody({ item, attemptId, onTag, onReport, onChanged }: { item: ReviewItem; attemptId: string; onTag: (q: string, t: string | null) => void; onReport: (item: ReviewItem) => void; onChanged: () => void }) {
  const { t } = useLang();
  const picked = selectedIds(item);
  const key = new Set(item.answer.split(",").map((s) => s.trim()));
  const ch = getChapter(item.chapterId);
  const wrongish = item.outcome === "incorrect" || item.outcome === "skipped" || item.outcome === "partial";
  const chosenWrong = picked.find((id) => !key.has(id));
  const commonMistake = chosenWrong && item.optionRationale?.[chosenWrong];

  return (
    <div className="space-y-5 border-t border-border p-4 text-sm">
      <div className="text-base text-primary"><RichBi text={item.question} /></div>

      {item.options ? (
        <ul className="space-y-2">
          {item.options.map((o) => {
            const isKey = key.has(o.id);
            const isPick = picked.includes(o.id);
            const why = item.optionRationale?.[o.id];
            return (
              <li key={o.id} className={cn("rounded-xl border p-3", isKey ? "border-correct" : isPick ? "border-incorrect" : "border-border")}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-full border border-border-strong text-xs font-semibold">{o.id}</span>
                  {isKey ? <span className="inline-flex items-center gap-1 text-xs font-medium text-correct"><CheckIcon size={14} /><T k="res.rev.correctAnswer" inline /></span> : null}
                  {isPick ? <span className={cn("inline-flex items-center gap-1 text-xs font-medium", isKey ? "text-correct" : "text-incorrect")}><T k="res.rev.yourAnswer" inline /></span> : null}
                </div>
                <div className="mt-1 text-primary"><RichBi text={o} /></div>
                {why ? <div className="mt-1.5 text-xs text-secondary"><RichBi text={why} /></div> : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {item.type === "numerical" ? (
        <dl className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-3"><dt className="text-xs text-secondary"><T k="res.rev.yourAnswer" /></dt><dd className="mt-1 tabular-nums text-primary">{item.response?.kind === "number" ? item.response.value : <T k="res.rev.noAnswer" />}</dd></div>
          <div className="rounded-xl border border-correct p-3"><dt className="text-xs text-secondary"><T k="res.rev.correctAnswer" /></dt><dd className="mt-1 tabular-nums text-primary">{item.answer}</dd></div>
        </dl>
      ) : null}

      {item.type === "written" ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-border p-3">
            <p className="text-xs text-secondary"><T k="res.rev.yourAnswer" /></p>
            <div className="mt-1 text-primary">
              {item.response?.kind === "written" && item.response.text ? <RichText text={item.response.text} /> : null}
              {item.response?.kind === "written" && item.response.photoIds.length > 0 ? <p className="mt-1 text-xs text-secondary"><T k="res.rev.photos" v={{ n: item.response.photoIds.length }} /></p> : null}
              {!item.response ? <T k="res.rev.noAnswer" /> : null}
            </div>
          </div>
          {item.response ? <WrittenEvaluation item={item} attemptId={attemptId} onChanged={onChanged} /> : null}
          {item.markingScheme ? (
            <div>
              <p className="mb-1 font-medium text-primary"><T k="res.rev.markingScheme" /></p>
              <ul className="space-y-1">{item.markingScheme.map((m, i) => <li key={i} className="flex justify-between gap-3 text-secondary"><span><Bi text={m.step} /></span><span className="tabular-nums">{m.marks}</span></li>)}</ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {commonMistake ? (
        <div className="rounded-xl border border-border-strong bg-surface-raised p-3">
          <p className="mb-1 text-xs font-medium text-primary"><T k="res.rev.commonMistake" /></p>
          <div className="text-secondary"><RichBi text={commonMistake} /></div>
        </div>
      ) : null}

      <div>
        <p className="mb-1 flex flex-wrap items-center gap-2 font-medium text-primary">
          <T k={item.type === "written" ? "ev.modelAnswer" : "res.rev.solution"} />
          {item.pyq?.explanation_source === "ai" ? <span className="rounded-full border border-review px-2 py-0.5 text-xs font-normal text-review"><T k="pyq.aiExplanation" inline /></span> : null}
        </p>
        <div className="text-secondary"><RichBi text={item.solution} /></div>
        {item.pyq ? <p className="mt-2 text-xs text-muted"><T k="pyq.source" v={{ exam: item.pyq.exam, year: item.pyq.year, no: item.pyq.question_no }} /></p> : null}
      </div>

      <dl className="grid gap-2 text-xs sm:grid-cols-3">
        <div><dt className="text-muted"><T k="res.rev.concept" /></dt><dd className="mt-0.5 text-secondary">{item.concepts.join(", ")}</dd></div>
        <div><dt className="text-muted"><T k="res.rev.ncert" /></dt><dd className="mt-0.5 text-secondary">{ch ? <><T k="res.ins.ncert" v={{ cls: item.ncertRef.class, ch: item.ncertRef.chapter }} inline /> · {item.ncertRef.section}</> : item.ncertRef.section}</dd></div>
        <div><dt className="text-muted"><T k="res.rev.time" /></dt><dd className="mt-0.5 tabular-nums text-secondary">{fmtTime(item.timeSpentSec)} <span className="text-muted">/ {fmtTime(item.targetSec)}</span>{item.fastWrong ? <> · <span className="text-review"><T k="res.rev.fast" inline /></span></> : null}</dd></div>
      </dl>

      {wrongish ? (
        <div>
          <p id={`tag-${item.questionId}`} className="mb-1 font-medium text-primary"><T k="res.tag.title" /></p>
          <ToggleGroup.Root type="single" value={item.mistakeType ?? ""} onValueChange={(v) => onTag(item.questionId, v || null)} aria-labelledby={`tag-${item.questionId}`} className="flex flex-wrap gap-2">
            {MISTAKE_TYPES.map((m) => (
              <ToggleGroup.Item key={m} value={m} className="min-h-11 rounded-xl border border-border-strong bg-surface-raised px-3 text-sm text-secondary transition-colors duration-150 ease-out hover:text-primary data-[state=on]:border-brand data-[state=on]:text-primary">
                {item.mistakeType === m ? <CheckIcon size={14} className="mr-1 inline" /> : null}
                <T k={`mistake.${m}`} inline />
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        </div>
      ) : null}

      <div className="flex justify-end">
        {/* The label names the question; once reported, the visible "Reported" text must be what is announced. */}
        <Button variant="ghost" onClick={() => onReport(item)} disabled={item.reported} aria-label={item.reported ? undefined : `${t("res.report.button").en}: ${item.position + 1}`}>
          <T k={item.reported ? "res.report.reported" : "res.report.button"} />
        </Button>
      </div>
      <span className="sr-only">{attemptId}</span>
    </div>
  );
}

export function ReviewList({ attemptId, items, openId, onOpenChange, onChanged }: { attemptId: string; items: ReviewItem[]; openId: string; onOpenChange: (id: string) => void; onChanged: () => void }) {
  useSyllabusVersion();
  const { t, str } = useLang();
  const [filter, setFilter] = useState<Filter>("all");
  const [list, setList] = useState(items);
  const [reporting, setReporting] = useState<ReviewItem | null>(null);
  const [tagError, setTagError] = useState(false);

  useEffect(() => setList(items), [items]);

  const counts = useMemo(() => Object.fromEntries((["all", "wrong", "skipped", "marked", "pending"] as Filter[]).map((f) => [f, list.filter((i) => matches(i, f)).length])) as Record<Filter, number>, [list]);
  const visible = list.filter((i) => matches(i, filter));

  const tag = async (questionId: string, mistakeType: string | null) => {
    const before = list;
    setTagError(false);
    setList((l) => l.map((i) => (i.questionId === questionId ? { ...i, mistakeType } : i)));
    try {
      const res = await fetch(`/api/attempts/${attemptId}/mistakes`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionId, mistakeType }) });
      if (!res.ok) throw new Error();
    } catch {
      setList(before);
      setTagError(true);
    }
  };

  return (
    <Card labelledBy="review-title" className="space-y-4">
      <CardHeader title={<T k="res.rev.title" />} titleId="review-title" className="mb-0" />
      <div role="group" aria-label={str("res.rev.filter")} className="flex flex-wrap gap-2">
        {(["all", "wrong", "skipped", "marked", "pending"] as Filter[]).filter((f) => f === "all" || counts[f] > 0).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={cn("min-h-11 rounded-xl border px-3 text-sm tabular-nums transition-colors duration-150 ease-out", filter === f ? "border-brand bg-surface-raised text-primary" : "border-border text-secondary hover:text-primary")}>
            <T k={`res.rev.f.${f}`} inline /> ({counts[f]})
          </button>
        ))}
      </div>
      {tagError ? <p role="alert" className="text-sm text-incorrect"><T k="res.tag.error" /></p> : null}

      <Accordion.Root type="single" collapsible value={openId} onValueChange={onOpenChange} className="space-y-3">
        {visible.map((item) => {
          const s = OUTCOME_STYLE[item.outcome];
          return (
            <Accordion.Item key={item.questionId} value={item.questionId} id={`rev-${item.questionId}`} className="scroll-mt-4 rounded-xl border border-border bg-surface-raised">
              <Accordion.Header asChild>
                <h3>
                  <Accordion.Trigger className="group flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors duration-150 ease-out hover:bg-surface-hover">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border-strong text-sm font-semibold tabular-nums">{item.position + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("flex items-center gap-1.5 text-sm font-medium", s.text)}>{s.icon}<T k={`res.outcome.${item.outcome}`} inline />{item.outcome !== "pending" && item.maxMarks > 0 ? <span className="tabular-nums text-secondary"> · {item.marks > 0 ? `+${item.marks}` : item.marks}</span> : null}</span>
                      <span className="mt-1 line-clamp-2 block text-sm text-primary"><RichBi text={{ en: item.question.en, hi: item.question.hi }} mode="en" /></span>
                      <span className="mt-1.5 flex flex-wrap gap-1.5"><SubjectChip subject={item.subject}><Bi text={t(`subject.${item.subject}`)} inline /></SubjectChip>{item.marked ? <span className="rounded-full border border-review px-2 py-0.5 text-xs text-review"><T k="res.rev.f.marked" inline /></span> : null}</span>
                    </span>
                    <ChevronDownIcon className="mt-1 shrink-0 text-secondary transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" />
                  </Accordion.Trigger>
                </h3>
              </Accordion.Header>
              <Accordion.Content className="data-[state=closed]:hidden">
                <ReviewBody item={item} attemptId={attemptId} onTag={(q, m) => void tag(q, m)} onReport={setReporting} onChanged={onChanged} />
              </Accordion.Content>
            </Accordion.Item>
          );
        })}
      </Accordion.Root>

      <ReportDialog item={reporting} attemptId={attemptId} onClose={() => setReporting(null)} onDone={(q) => setList((l) => l.map((i) => (i.questionId === q ? { ...i, reported: true } : i)))} />
    </Card>
  );
}
