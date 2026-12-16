"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";
import { ConfirmButton } from "./confirm-button";
import { adminFetch, field } from "./api";

interface Term { id: string; subject: string; en: string; hi: string }
const SUBJECTS = ["physics", "chemistry", "maths", "biology"];

export function GlossaryTab({ onExpired }: { onExpired: () => void }) {
  const [terms, setTerms] = useState<Term[] | null>(null);
  const [subject, setSubject] = useState("physics");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState({ en: "", hi: "" });
  const [editing, setEditing] = useState<Term | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await adminFetch<{ terms: Term[] }>("glossary", undefined, onExpired);
    if (r.ok) setTerms(r.data.terms);
  }, [onExpired]);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => (terms ?? []).filter((t) => t.subject === subject && `${t.en} ${t.hi}`.toLowerCase().includes(search.toLowerCase())), [terms, subject, search]);

  const save = async () => {
    const body = { subject, en: (editing?.en ?? draft.en).trim(), hi: (editing?.hi ?? draft.hi).trim() };
    const r = editing ? await adminFetch(`glossary/${editing.id}`, { method: "PUT", body }, onExpired) : await adminFetch("glossary", { method: "POST", body }, onExpired);
    setMessage({ ok: r.ok, text: r.ok ? (editing ? "Term updated." : "Term added.") : r.message });
    if (r.ok) {
      setEditing(null);
      setDraft({ en: "", hi: "" });
      await load();
    }
  };
  const remove = async (t: Term) => {
    const r = await adminFetch(`glossary/${t.id}`, { method: "DELETE" }, onExpired);
    setMessage({ ok: r.ok, text: r.ok ? "Term deleted." : r.message });
    if (r.ok) await load();
  };

  if (!terms) return <Skeleton className="h-40 w-full" />;
  const form = editing ?? { ...draft };

  return (
    <div className="space-y-4">
      <p className="text-sm text-secondary">These terms are given to the question writer, the translator and the examiner so Hindi wording matches NCERT. Changes apply within about 30 seconds.</p>
      <div className="flex flex-wrap items-end gap-3">
        <div><label htmlFor="g-sub" className="mb-1 block text-xs text-secondary">Subject</label><select id="g-sub" className={field} value={subject} onChange={(e) => { setSubject(e.target.value); setEditing(null); }}>{SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
        <div className="min-w-[200px] flex-1"><label htmlFor="g-search" className="mb-1 block text-xs text-secondary">Search</label><input id="g-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} className={field} /></div>
        <p role="status" className="pb-3 text-sm tabular-nums text-secondary">{shown.length} terms</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface-raised p-4">
        <div className="min-w-[180px] flex-1"><label htmlFor="g-en" className="mb-1 block text-xs text-secondary">English term</label><input id="g-en" className={field} value={form.en} onChange={(e) => (editing ? setEditing({ ...editing, en: e.target.value }) : setDraft({ ...draft, en: e.target.value }))} required /></div>
        <div className="min-w-[180px] flex-1"><label htmlFor="g-hi" className="mb-1 block text-xs text-secondary">NCERT Hindi term</label><input id="g-hi" lang="hi" className={field} value={form.hi} onChange={(e) => (editing ? setEditing({ ...editing, hi: e.target.value }) : setDraft({ ...draft, hi: e.target.value }))} required /></div>
        <Button type="submit" variant="primary">{editing ? "Save changes" : "Add term"}</Button>
        {editing ? <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button> : null}
      </form>
      {message ? <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-correct" : "text-incorrect"}`}>{message.text}</p> : null}

      <div role="region" aria-label="Glossary terms, scrolls sideways" tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[420px] border-collapse text-left text-sm">
          <caption className="sr-only">Glossary terms for {subject}</caption>
          <thead className="bg-surface-raised text-xs text-secondary"><tr><th scope="col" className="px-3 py-2 font-medium">English</th><th scope="col" className="px-3 py-2 font-medium">Hindi</th><th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id} className="border-t border-border">
                <th scope="row" className="px-3 py-1.5 font-normal text-primary">{t.en}</th>
                <td lang="hi" className="px-3 py-1.5 text-primary">{t.hi}</td>
                <td className="px-3 py-1.5 text-right"><Button variant="ghost" onClick={() => { setEditing(t); setMessage(null); }} aria-label={`Edit ${t.en}`}>Edit</Button><ConfirmButton label="Delete" ariaLabel={t.en} onConfirm={() => void remove(t)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
