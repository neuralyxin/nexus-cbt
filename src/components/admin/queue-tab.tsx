"use client";

import { useCallback, useEffect, useState } from "react";
import { RichBi } from "@/components/math/rich-text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";
import type { Bilingual } from "@/lib/types";
import { adminFetch, field } from "./api";
import { ConfirmButton } from "./confirm-button";

interface Item {
  id: string;
  source: "ai_generated" | "pyq";
  status: "unverified" | "flagged";
  type: string;
  subject: string;
  chapterId: string;
  difficulty: string;
  question: Bilingual;
  options: Array<{ id: string; en: string; hi: string }> | null;
  answer: string;
  solution: Bilingual;
  pyq: { exam: string; year: number; session: string; question_no: number; source_document?: string; official_key?: string; dropped: boolean; bonus: boolean; explanation_source: string | null; hi_source: string } | null;
  flags: Array<{ id: string; reason: string; note: string | null }>;
}

const REASON: Record<string, string> = { wrong_answer: "Key looks wrong", unclear: "Unclear question", wrong_translation: "Hindi/English mismatch", out_of_syllabus: "Out of syllabus", other: "Other" };

export function QueueTab({ onExpired }: { onExpired: () => void }) {
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; pageSize: number; items: Item[] } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    const r = await adminFetch<{ total: number; pageSize: number; items: Item[] }>(`queue?page=${page}${status ? `&status=${status}` : ""}${source ? `&source=${source}` : ""}`, undefined, onExpired);
    if (r.ok) {
      setData(r.data);
      setState("ready");
    } else setState("error");
  }, [page, status, source, onExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, action: "verify" | "flag" | "dismiss_flags" | "delete") => {
    const r = await adminFetch<{ ok: true }>(`questions/${id}`, { method: "POST", body: { action } }, onExpired);
    // Shown above the list: after approving, the card itself leaves the queue.
    const label = { verify: "Approved", flag: "Flagged", dismiss_flags: "Reports dismissed", delete: "Deleted" }[action];
    setNotice({ ok: r.ok, text: r.ok ? `${label}. ${data ? Math.max(0, data.total - (action === "flag" && !status ? 0 : 1)) : 0} left in this view.` : r.message });
    if (r.ok) await load();
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="q-status" className="mb-1 block text-xs text-secondary">Status</label>
          <select id="q-status" className={field} value={status} onChange={(e) => { setPage(0); setStatus(e.target.value); }}>
            <option value="">Unverified and flagged</option><option value="unverified">Unverified only</option><option value="flagged">Flagged only</option>
          </select>
        </div>
        <div>
          <label htmlFor="q-source" className="mb-1 block text-xs text-secondary">Source</label>
          <select id="q-source" className={field} value={source} onChange={(e) => { setPage(0); setSource(e.target.value); }}>
            <option value="">All sources</option><option value="ai_generated">AI-generated</option><option value="pyq">Past-year</option>
          </select>
        </div>
        <p role="status" className="pb-3 text-sm tabular-nums text-secondary">{data ? `${data.total} waiting` : ""}</p>
      </div>

      {notice ? <p role={notice.ok ? "status" : "alert"} className={`rounded-xl border bg-surface-raised p-3 text-sm ${notice.ok ? "border-correct text-correct" : "border-incorrect text-incorrect"}`}>{notice.text}</p> : null}
      {state === "loading" && !data ? <Skeleton className="h-48 w-full" /> : null}
      {state === "error" ? <ErrorState title="Couldn't load the queue" body="Check your connection and try again." retryLabel="Try again" onRetry={() => void load()} /> : null}
      {data && data.items.length === 0 ? <p className="rounded-xl border border-dashed border-border-strong p-4 text-sm text-secondary">Nothing is waiting for review.</p> : null}

      <ul className="space-y-4">
        {data?.items.map((q) => {
          const key = new Set(q.answer.split(","));
          return (
            <li key={q.id}>
              <Card as="article" className="space-y-3 !p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full border px-2.5 py-0.5 ${q.status === "flagged" ? "border-incorrect text-incorrect" : "border-border-strong text-secondary"}`}>{q.status === "flagged" ? "Flagged" : "Unverified"}</span>
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-secondary">{q.source === "pyq" ? "Past-year" : "AI-generated"}</span>
                  <span className="text-muted">{q.subject} · {q.chapterId} · {q.type} · {q.difficulty}</span>
                  {q.pyq ? <span className="text-muted">{q.pyq.exam} {q.pyq.year} {q.pyq.session} Q{q.pyq.question_no}{q.pyq.dropped ? " · DROPPED" : ""}{q.pyq.bonus ? " · BONUS" : ""}</span> : null}
                </div>
                {q.pyq ? (
                  <p className="text-xs text-muted">Source: {q.pyq.source_document ?? "—"} · Official key: {q.pyq.official_key ?? "—"} · Hindi: {q.pyq.hi_source} · Explanation: {q.pyq.explanation_source ?? "none"}</p>
                ) : null}
                <div className="text-base text-primary"><RichBi text={q.question} /></div>
                {q.options ? (
                  <ul className="space-y-1 text-sm">
                    {q.options.map((o) => (
                      <li key={o.id} className="flex gap-2">
                        <span className={`w-14 shrink-0 font-medium ${key.has(o.id) ? "text-correct" : "text-secondary"}`}>{o.id}{key.has(o.id) ? " ✓ key" : ""}</span>
                        <span className="text-primary"><RichBi text={o} /></span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-primary">Key: <span className="tabular-nums">{q.answer}</span></p>}
                <details className="text-sm"><summary className="inline-flex min-h-11 cursor-pointer items-center text-secondary">Solution</summary><div className="text-secondary"><RichBi text={q.solution} /></div></details>
                {q.flags.length > 0 ? (
                  <div className="rounded-xl border border-incorrect/40 bg-surface-raised p-3 text-sm">
                    <p className="font-medium text-primary">{q.flags.length} student report{q.flags.length > 1 ? "s" : ""}</p>
                    <ul className="mt-1 space-y-1 text-secondary">{q.flags.map((f) => <li key={f.id}>{REASON[f.reason] ?? f.reason}{f.note ? `: ${f.note}` : ""}</li>)}</ul>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" onClick={() => void act(q.id, "verify")}>Approve</Button>
                  {q.status !== "flagged" ? <Button variant="secondary" onClick={() => void act(q.id, "flag")}>Flag</Button> : null}
                  {q.flags.length > 0 || q.status === "flagged" ? <Button variant="secondary" onClick={() => void act(q.id, "dismiss_flags")}>Dismiss reports</Button> : null}
                  <ConfirmButton label="Delete" confirmLabel="Confirm delete" onConfirm={() => void act(q.id, "delete")} />
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      {data && pages > 1 ? (
        <div className="flex items-center gap-3">
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-sm tabular-nums text-secondary">Page {page + 1} of {pages}</span>
          <Button variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      ) : null}
    </div>
  );
}
