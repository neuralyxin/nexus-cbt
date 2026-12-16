"use client";

import { useCallback, useEffect, useState } from "react";
import { RichBi, RichText } from "@/components/math/rich-text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import type { Bilingual } from "@/lib/types";
import { adminFetch, field } from "./api";

interface Item {
  id: string;
  question: { question: Bilingual; solution: Bilingual } | null;
  transcript: string;
  source: string;
  marks: number | null;
  maxMarks: number;
  steps: Array<{ index: number; step: Bilingual; maxMarks: number; awarded: number; evidence: string }> | null;
  confidence: string | null;
  studentNote: string | null;
}

export function RechecksTab({ onExpired }: { onExpired: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>({});

  const load = useCallback(async () => {
    const r = await adminFetch<{ items: Item[] }>("rechecks", undefined, onExpired);
    if (r.ok) {
      setItems(r.data.items);
      setMarks(Object.fromEntries(r.data.items.map((i) => [i.id, String(i.marks ?? 0)])));
    }
  }, [onExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async (i: Item) => {
    const value = Number(marks[i.id]);
    if (!Number.isFinite(value) || value < 0 || value > i.maxMarks) return setMsg((m) => ({ ...m, [i.id]: { ok: false, text: `Enter marks from 0 to ${i.maxMarks}.` } }));
    const r = await adminFetch<{ marks: number }>(`rechecks/${i.id}`, { method: "POST", body: { marks: value } }, onExpired);
    setMsg((m) => ({ ...m, [i.id]: { ok: r.ok, text: r.ok ? `Saved. The student now sees ${r.data.marks} / ${i.maxMarks} as teacher-reviewed.` : r.message } }));
    if (r.ok) setTimeout(() => void load(), 1200);
  };

  if (!items) return <Skeleton className="h-40 w-full" />;
  if (items.length === 0) return <p className="rounded-xl border border-dashed border-border-strong p-4 text-sm text-secondary">No recheck requests are waiting.</p>;

  return (
    <ul className="space-y-4">
      {items.map((i) => (
        <li key={i.id}>
          <Card as="article" className="space-y-3 !p-4">
            {i.question ? <div className="text-sm text-primary"><RichBi text={i.question.question} mode="en" /></div> : null}
            <div className="rounded-xl border border-border bg-surface-raised p-3">
              <p className="text-xs text-secondary">Student's answer ({i.source === "typed" ? "typed" : "read from photo"}, as confirmed by the student)</p>
              <div className="mt-1 text-sm text-primary"><RichText text={i.transcript} /></div>
            </div>
            {i.steps ? (
              <table className="w-full text-left text-sm">
                <caption className="sr-only">AI marks per step</caption>
                <thead className="text-xs text-secondary"><tr><th scope="col" className="py-1 font-medium">Step</th><th scope="col" className="py-1 font-medium">AI marks</th><th scope="col" className="py-1 font-medium">Evidence</th></tr></thead>
                <tbody>{i.steps.map((s) => <tr key={s.index} className="border-t border-border align-top"><th scope="row" className="py-1.5 pr-3 font-normal text-primary">{s.step.en}</th><td className="py-1.5 pr-3 tabular-nums">{s.awarded}/{s.maxMarks}</td><td className="py-1.5 text-xs text-secondary"><RichText text={s.evidence} /></td></tr>)}</tbody>
              </table>
            ) : null}
            {i.studentNote ? <p className="text-sm text-secondary">Student's note: “{i.studentNote}”</p> : null}
            <p className="text-xs text-muted">AI gave {i.marks} / {i.maxMarks} with {i.confidence ?? "unknown"} confidence.</p>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor={`m-${i.id}`} className="mb-1 block text-xs text-secondary">Final marks (0 to {i.maxMarks}, steps of 0.5)</label>
                <input id={`m-${i.id}`} type="number" inputMode="decimal" step={0.5} min={0} max={i.maxMarks} value={marks[i.id] ?? ""} onChange={(e) => setMarks((m) => ({ ...m, [i.id]: e.target.value }))} className={`${field} w-32 tabular-nums`} />
              </div>
              <Button variant="primary" onClick={() => void resolve(i)}>Confirm marks</Button>
            </div>
            {msg[i.id] ? <p role={msg[i.id]!.ok ? "status" : "alert"} className={`text-sm ${msg[i.id]!.ok ? "text-correct" : "text-incorrect"}`}>{msg[i.id]!.text}</p> : null}
          </Card>
        </li>
      ))}
    </ul>
  );
}
