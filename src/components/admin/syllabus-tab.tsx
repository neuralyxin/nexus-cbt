"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";
import type { ExamTag, SyllabusChapter, SyllabusTopic } from "@/data/syllabus";
import { adminFetch, field } from "./api";
import { ConfirmButton } from "./confirm-button";

interface VersionRow { id: string; version: string; note: string | null; active: boolean; createdAt: string }
interface Loaded { active: { id: string; version: string; label: string; chapters: SyllabusChapter[] } | null; versions: VersionRow[] }

const TAGS: Array<[ExamTag, string]> = [["board", "Board"], ["jee_main", "JEE Main"], ["jee_adv", "JEE Adv"], ["neet", "NEET"]];
const PREFIX: Record<string, string> = { physics: "phy", chemistry: "chem", maths: "mat", biology: "bio" };
const SUBJECTS = ["physics", "chemistry", "maths", "biology"];

function ChapterEditor({ chapter, onChange }: { chapter: SyllabusChapter; onChange: (c: SyllabusChapter) => void }) {
  const [slug, setSlug] = useState("");
  const [en, setEn] = useState("");
  const [hi, setHi] = useState("");
  const setTopic = (id: string, patch: Partial<SyllabusTopic>) => onChange({ ...chapter, topics: chapter.topics.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  const canAdd = /^[a-z0-9-]+$/.test(slug) && en.trim() && hi.trim();

  return (
    <details className="rounded-xl border border-border bg-surface-raised">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
        <span className="tabular-nums text-muted">Ch {chapter.num}</span>
        <span className="text-primary">{chapter.name.en}</span>
        <span lang="hi" className="text-secondary">{chapter.name.hi}</span>
        {chapter.retired ? <span className="rounded-full border border-incorrect px-2 py-0.5 text-xs text-incorrect">Retired</span> : null}
        <span className="ml-auto text-xs text-muted">{chapter.topics.filter((t) => !t.retired).length} topics</span>
      </summary>
      <div className="space-y-4 border-t border-border p-3">
        <p className="text-xs text-muted">ID <code className="text-secondary">{chapter.id}</code> is fixed: questions point at it.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label htmlFor={`en-${chapter.id}`} className="mb-1 block text-xs text-secondary">English name</label><input id={`en-${chapter.id}`} className={field} value={chapter.name.en} onChange={(e) => onChange({ ...chapter, name: { ...chapter.name, en: e.target.value } })} /></div>
          <div><label htmlFor={`hi-${chapter.id}`} className="mb-1 block text-xs text-secondary">NCERT Hindi name</label><input id={`hi-${chapter.id}`} lang="hi" className={field} value={chapter.name.hi} onChange={(e) => onChange({ ...chapter, name: { ...chapter.name, hi: e.target.value } })} /></div>
        </div>
        <fieldset className="flex flex-wrap gap-x-5">
          <legend className="mb-1 text-xs text-secondary">Exams that include this chapter</legend>
          {TAGS.map(([tag, label]) => (
            <label key={tag} className="flex min-h-11 items-center gap-2 text-sm text-primary"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={chapter.tags.includes(tag)} onChange={(e) => onChange({ ...chapter, tags: e.target.checked ? [...chapter.tags, tag] : chapter.tags.filter((t) => t !== tag) })} />{label}</label>
          ))}
          <label className="flex min-h-11 items-center gap-2 text-sm text-primary"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={chapter.retired === true} onChange={(e) => onChange({ ...chapter, retired: e.target.checked || undefined })} />Retire this chapter</label>
        </fieldset>

        <div role="region" aria-label={`Topics of ${chapter.name.en}, scrolls sideways`} tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <caption className="sr-only">Topics of {chapter.name.en}</caption>
            <thead className="bg-surface text-xs text-secondary"><tr><th scope="col" className="px-2 py-2 font-medium">Topic ID</th><th scope="col" className="px-2 py-2 font-medium">English</th><th scope="col" className="px-2 py-2 font-medium">Hindi</th><th scope="col" className="px-2 py-2 font-medium">Retired</th></tr></thead>
            <tbody>
              {chapter.topics.map((t) => (
                <tr key={t.id} className="border-t border-border align-middle">
                  <th scope="row" className="px-2 py-1 text-xs font-normal text-muted">{t.id.slice(chapter.id.length + 1)}</th>
                  <td className="px-2 py-1"><input aria-label={`English name of ${t.id}`} className={field} value={t.name.en} onChange={(e) => setTopic(t.id, { name: { ...t.name, en: e.target.value } })} /></td>
                  <td className="px-2 py-1"><input aria-label={`Hindi name of ${t.id}`} lang="hi" className={field} value={t.name.hi} onChange={(e) => setTopic(t.id, { name: { ...t.name, hi: e.target.value } })} /></td>
                  <td className="px-2 py-1"><label className="flex size-11 items-center justify-center"><input type="checkbox" aria-label={`Retire ${t.id}`} className="size-5 accent-[var(--brand)]" checked={t.retired === true} onChange={(e) => setTopic(t.id, { retired: e.target.checked || undefined })} /></label></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); if (!canAdd) return; onChange({ ...chapter, topics: [...chapter.topics, { id: `${chapter.id}-${slug}`, name: { en: en.trim(), hi: hi.trim() } }] }); setSlug(""); setEn(""); setHi(""); }} className="flex flex-wrap items-end gap-2">
          <div className="w-36"><label htmlFor={`ns-${chapter.id}`} className="mb-1 block text-xs text-secondary">New topic ID suffix</label><input id={`ns-${chapter.id}`} className={field} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} placeholder="meter-bridge" /></div>
          <div className="min-w-[140px] flex-1"><label htmlFor={`ne-${chapter.id}`} className="mb-1 block text-xs text-secondary">English</label><input id={`ne-${chapter.id}`} className={field} value={en} onChange={(e) => setEn(e.target.value)} /></div>
          <div className="min-w-[140px] flex-1"><label htmlFor={`nh-${chapter.id}`} className="mb-1 block text-xs text-secondary">Hindi</label><input id={`nh-${chapter.id}`} lang="hi" className={field} value={hi} onChange={(e) => setHi(e.target.value)} /></div>
          <Button type="submit" variant="secondary" disabled={!canAdd}>Add topic</Button>
        </form>
      </div>
    </details>
  );
}

export function SyllabusTab({ onExpired }: { onExpired: () => void }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [chapters, setChapters] = useState<SyllabusChapter[]>([]);
  const [baseline, setBaseline] = useState("");
  const [loadedFrom, setLoadedFrom] = useState("");
  const [subject, setSubject] = useState("physics");
  const [cls, setCls] = useState(12);
  const [note, setNote] = useState("");
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string; problems?: string[] } | null>(null);
  const [nc, setNc] = useState({ num: "", en: "", hi: "" });

  const refresh = useCallback(async (keepEdits = false) => {
    const r = await adminFetch<Loaded>("syllabus", undefined, onExpired);
    if (!r.ok) return;
    setData(r.data);
    if (!keepEdits && r.data.active) {
      setChapters(r.data.active.chapters);
      setBaseline(JSON.stringify(r.data.active.chapters));
      setLoadedFrom(r.data.active.version);
      setLabel(r.data.active.label);
    }
  }, [onExpired]);
  useEffect(() => { void refresh(); }, [refresh]);

  const dirty = JSON.stringify(chapters) !== baseline;
  const shown = useMemo(() => chapters.filter((c) => c.subject === subject && c.classLevel === cls).sort((a, b) => a.num - b.num), [chapters, subject, cls]);
  const replace = (c: SyllabusChapter) => setChapters((all) => all.map((x) => (x.id === c.id ? c : x)));

  const save = async () => {
    const r = await adminFetch<{ ok: true; version: string }>("syllabus", { method: "POST", body: { chapters, note: note || undefined, label: label || undefined } }, onExpired);
    if (r.ok) {
      setMsg({ ok: true, text: `Saved as ${r.data.version}. It is NOT live yet: publish it from the version history below.` });
      setNote("");
      setBaseline(JSON.stringify(chapters));
      await refresh(true);
    } else {
      const problems = (r as unknown as { problems?: string[] }).problems;
      setMsg({ ok: false, text: r.message, problems });
    }
  };

  const load = async (id: string, version: string) => {
    const r = await adminFetch<{ chapters: SyllabusChapter[] }>(`syllabus/${id}`, undefined, onExpired);
    if (r.ok) {
      setChapters(r.data.chapters);
      setBaseline(JSON.stringify(r.data.chapters));
      setLoadedFrom(version);
      setMsg({ ok: true, text: `Loaded ${version} into the editor.` });
    }
  };

  const publish = async (id: string, version: string) => {
    const r = await adminFetch<{ ok: true }>(`syllabus/${id}/activate`, { method: "POST", body: {} }, onExpired);
    setMsg({ ok: r.ok, text: r.ok ? `${version} is now live. Students pick it up the next time they open the app.` : r.message });
    if (r.ok) await refresh(true);
  };

  const addChapter = () => {
    const num = Number(nc.num);
    const id = `${PREFIX[subject]}${cls}-${String(num).padStart(2, "0")}`;
    if (!Number.isInteger(num) || num < 1 || !nc.en.trim() || !nc.hi.trim()) return setMsg({ ok: false, text: "Give the new chapter a number, an English name and a Hindi name." });
    if (chapters.some((c) => c.id === id)) return setMsg({ ok: false, text: `${id} already exists. Edit or un-retire it instead.` });
    setChapters((all) => [...all, { id, subject: subject as SyllabusChapter["subject"], classLevel: cls as 11 | 12, num, name: { en: nc.en.trim(), hi: nc.hi.trim() }, tags: ["board"], topics: [] }]);
    setNc({ num: "", en: "", hi: "" });
    setMsg({ ok: true, text: `Added ${id}. Review its exam tags, then save.` });
  };

  if (!data) return <Skeleton className="h-56 w-full" />;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-surface-raised p-4 text-sm text-secondary">
        <p className="font-medium text-primary">Live version: <span className="tabular-nums">{data.active?.version ?? "built-in"}</span></p>
        <p className="mt-1">Chapter and topic IDs can't be removed or renumbered, because questions and results point at them. Retire a chapter or topic to stop it appearing in new tests. Each save makes a new version that is not live until you publish it, so a mistake is a rollback, not an incident.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div><label htmlFor="s-sub" className="mb-1 block text-xs text-secondary">Subject</label><select id="s-sub" className={field} value={subject} onChange={(e) => setSubject(e.target.value)}>{SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
        <div><label htmlFor="s-cls" className="mb-1 block text-xs text-secondary">Class</label><select id="s-cls" className={field} value={cls} onChange={(e) => setCls(Number(e.target.value))}><option value={11}>11</option><option value={12}>12</option></select></div>
        <p role="status" className="pb-3 text-sm tabular-nums text-secondary">{shown.length} chapters · editing {loadedFrom}{dirty ? " · unsaved changes" : ""}</p>
      </div>

      <div className="space-y-2">{shown.map((c) => <ChapterEditor key={c.id} chapter={c} onChange={replace} />)}</div>

      <form onSubmit={(e) => { e.preventDefault(); addChapter(); }} className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-border-strong p-3">
        <div className="w-24"><label htmlFor="nc-num" className="mb-1 block text-xs text-secondary">NCERT ch.</label><input id="nc-num" type="number" min={1} className={field} value={nc.num} onChange={(e) => setNc({ ...nc, num: e.target.value })} /></div>
        <div className="min-w-[160px] flex-1"><label htmlFor="nc-en" className="mb-1 block text-xs text-secondary">New chapter (English)</label><input id="nc-en" className={field} value={nc.en} onChange={(e) => setNc({ ...nc, en: e.target.value })} /></div>
        <div className="min-w-[160px] flex-1"><label htmlFor="nc-hi" className="mb-1 block text-xs text-secondary">New chapter (Hindi)</label><input id="nc-hi" lang="hi" className={field} value={nc.hi} onChange={(e) => setNc({ ...nc, hi: e.target.value })} /></div>
        <Button type="submit" variant="secondary">Add to {subject} class {cls}</Button>
      </form>

      <div className="space-y-3 rounded-xl border border-border bg-surface-raised p-4">
        <div className="flex flex-wrap gap-3">
          <div className="min-w-[200px] flex-1"><label htmlFor="s-label" className="mb-1 block text-xs text-secondary">Version label</label><input id="s-label" className={field} value={label} onChange={(e) => setLabel(e.target.value)} /></div>
          <div className="min-w-[240px] flex-[2]"><label htmlFor="s-note" className="mb-1 block text-xs text-secondary">What changed (optional)</label><input id="s-note" className={field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></div>
        </div>
        <Button variant="primary" onClick={() => void save()} disabled={!dirty}>Save as new version</Button>
        {msg ? (
          <div role={msg.ok ? "status" : "alert"} className={`rounded-xl border p-3 text-sm ${msg.ok ? "border-correct text-correct" : "border-incorrect text-incorrect"}`}>
            <p>{msg.text}</p>
            {msg.problems ? <ul className="mt-1 list-disc pl-5 text-secondary">{msg.problems.map((p) => <li key={p}>{p}</li>)}</ul> : null}
          </div>
        ) : null}
      </div>

      <div role="region" aria-label="Version history, scrolls sideways" tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
          <caption className="sr-only">Saved syllabus versions, newest first</caption>
          <thead className="bg-surface-raised text-xs text-secondary"><tr><th scope="col" className="px-3 py-2 font-medium">Version</th><th scope="col" className="px-3 py-2 font-medium">Note</th><th scope="col" className="px-3 py-2 font-medium">Saved</th><th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {data.versions.map((v) => (
              <tr key={v.id} className="border-t border-border align-middle">
                <th scope="row" className="px-3 py-2 font-normal text-primary">{v.version}{v.active ? <span className="ml-2 rounded-full border border-correct px-2 py-0.5 text-xs text-correct">Live</span> : null}</th>
                <td className="px-3 py-2 text-xs text-secondary">{v.note ?? "—"}</td>
                <td className="px-3 py-2 text-xs tabular-nums text-secondary">{new Date(v.createdAt).toLocaleString()}</td>
                <td className="whitespace-nowrap px-3 py-1 text-right">
                  <Button variant="ghost" onClick={() => void load(v.id, v.version)} aria-label={`Load ${v.version} into the editor`}>Load</Button>
                  {!v.active ? <ConfirmButton label="Publish" confirmLabel="Confirm publish" ariaLabel={v.version} onConfirm={() => void publish(v.id, v.version)} /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
