"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { csvToObjects } from "@/lib/csv";
import { adminFetch } from "./api";

interface Outcome { index: number; ok: boolean; errors: string[]; warnings: string[]; label: string; duplicate?: boolean; hindi?: string; explanationCheck?: string }

const COLUMNS = ["exam", "year", "session", "question_no", "class", "subject", "chapter_id", "topic_ids", "type", "difficulty", "question_en", "question_hi", "opt_a_en", "opt_a_hi", "opt_b_en", "opt_b_hi", "opt_c_en", "opt_c_hi", "opt_d_en", "opt_d_hi", "answer", "source_document", "dropped", "bonus", "solution_en", "solution_hi"];

function template(): string {
  const example: Record<string, string> = { exam: "NEET", year: "2099", session: "EXAMPLE", question_no: "1", class: "12", subject: "physics", chapter_id: "phy12-03", topic_ids: "phy12-03-ohm", type: "mcq_single", difficulty: "easy", question_en: "Replace this row with a real question typed from the official paper.", opt_a_en: "Option A", opt_b_en: "Option B", opt_c_en: "Option C", opt_d_en: "Option D", answer: "A", source_document: "Official paper and answer key file name", dropped: "no", bonus: "no" };
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `${COLUMNS.join(",")}\n${COLUMNS.map((c) => esc(example[c] ?? "")).join(",")}\n`;
}

export function PyqTab({ onExpired }: { onExpired: () => void }) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [parseError, setParseError] = useState("");
  const [translate, setTranslate] = useState(true);
  const [explain, setExplain] = useState(true);
  const [busy, setBusy] = useState<"" | "check" | "import">("");
  const [report, setReport] = useState<{ dry: boolean; results: Outcome[] } | null>(null);
  const [progress, setProgress] = useState("");

  const parse = (raw: string) => {
    setReport(null);
    setParseError("");
    try {
      const t = raw.trim();
      const parsed = t.startsWith("[") ? (JSON.parse(t) as Record<string, unknown>[]) : csvToObjects(t);
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("No rows found.");
      setRows(parsed);
    } catch (e) {
      setRows(null);
      setParseError(e instanceof Error ? e.message : "Could not read this file.");
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const t = await f.text();
    setText(t);
    parse(t);
  };

  const run = async (dry: boolean) => {
    if (!rows) return;
    setBusy(dry ? "check" : "import");
    // Rows that call a model go in small batches so each request stays inside the function time limit.
    const size = dry ? 200 : translate || explain ? 6 : 50;
    const all: Outcome[] = [];
    for (let i = 0; i < rows.length; i += size) {
      setProgress(dry ? "" : `Importing ${Math.min(i + size, rows.length)} of ${rows.length}…`);
      const r = await adminFetch<{ results: Outcome[] }>("pyq/import", { method: "POST", body: { rows: rows.slice(i, i + size), dryRun: dry, translate: !dry && translate, explain: !dry && explain } }, onExpired);
      if (!r.ok) {
        all.push({ index: i, ok: false, errors: [r.message], warnings: [], label: `Rows ${i + 1}–${Math.min(i + size, rows.length)}` });
        break;
      }
      all.push(...r.data.results.map((x) => ({ ...x, index: x.index + i })));
    }
    setReport({ dry, results: all });
    setBusy("");
    setProgress("");
  };

  const ok = report?.results.filter((r) => r.ok).length ?? 0;
  const bad = (report?.results.length ?? 0) - ok;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-surface-raised p-4 text-sm text-secondary">
        <p className="font-medium text-primary">Only past-year questions typed from official papers belong here.</p>
        <p className="mt-1">Each row needs the official answer key and the source document. Models never create past-year questions; they can only translate missing Hindi and explain the official answer, and both are labelled. Imported rows start as <em>unverified</em>: approve them in the Review queue.</p>
        <button type="button" onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([template()], { type: "text/csv" })); a.download = "pyq-template.csv"; a.click(); }} className="mt-2 inline-flex min-h-11 items-center text-brand underline underline-offset-4">Download the CSV template</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <label htmlFor="pyq-file" className="mb-1 block text-sm text-secondary">Upload a CSV or JSON file</label>
          <input id="pyq-file" type="file" accept=".csv,.json,text/csv,application/json" onChange={(e) => void onFile(e.target.files?.[0])} className="block w-full text-sm text-secondary file:mr-3 file:min-h-11 file:rounded-xl file:border file:border-border-strong file:bg-surface-raised file:px-4 file:text-primary" />
        </div>
        <div>
          <label htmlFor="pyq-text" className="mb-1 block text-sm text-secondary">…or paste it here</label>
          <textarea id="pyq-text" rows={4} value={text} onChange={(e) => { setText(e.target.value); setRows(null); setReport(null); }} onBlur={() => text.trim() && parse(text)} className="w-full rounded-xl border border-border-strong bg-surface-raised p-3 font-mono text-xs text-primary" />
        </div>
      </div>
      {parseError ? <p role="alert" className="text-sm text-incorrect">{parseError}</p> : null}
      {rows ? <p role="status" className="text-sm tabular-nums text-secondary">{rows.length} row{rows.length > 1 ? "s" : ""} read.</p> : null}

      <fieldset className="flex flex-wrap gap-x-6">
        <legend className="sr-only">AI help while importing</legend>
        <label className="flex min-h-11 items-center gap-2 text-sm text-primary"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={translate} onChange={(e) => setTranslate(e.target.checked)} />Translate missing Hindi (labelled AI)</label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-primary"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={explain} onChange={(e) => setExplain(e.target.checked)} />Explain answers with no official solution (labelled AI, checked against the key)</label>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void run(true)} disabled={!rows || busy !== ""}>{busy === "check" ? "Checking…" : "Check rows (no changes)"}</Button>
        <Button variant="primary" onClick={() => void run(false)} disabled={!rows || busy !== ""}>{busy === "import" ? "Importing…" : "Import rows"}</Button>
      </div>
      {progress ? <p role="status" className="text-sm text-secondary">{progress}</p> : null}

      {report ? (
        <div className="space-y-2">
          <p role="status" className="text-sm font-medium text-primary tabular-nums">{report.dry ? "Check complete" : "Import complete"}: {ok} {report.dry ? "ready" : "imported"}, {bad} {bad === 1 ? "needs" : "need"} attention.</p>
          <div role="region" aria-label="Import results, scrolls sideways" tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <caption className="sr-only">Result for each row</caption>
              <thead className="bg-surface-raised text-xs text-secondary"><tr><th scope="col" className="px-3 py-2 font-medium">Row</th><th scope="col" className="px-3 py-2 font-medium">Result</th><th scope="col" className="px-3 py-2 font-medium">Details</th></tr></thead>
              <tbody>
                {report.results.map((r) => (
                  <tr key={r.index} className="border-t border-border align-top">
                    <th scope="row" className="px-3 py-2 font-normal text-primary">{r.index + 1}. {r.label}</th>
                    <td className={`px-3 py-2 font-medium ${r.ok ? "text-correct" : "text-incorrect"}`}>{r.ok ? (report.dry ? "✓ Ready" : "✓ Imported") : r.duplicate ? "– Duplicate" : "✕ Rejected"}</td>
                    <td className="px-3 py-2 text-xs text-secondary">
                      {r.errors.map((e) => <p key={e} className="text-incorrect">{e}</p>)}
                      {/* Warnings about Hindi and explanations only matter once a row is acceptable. */}
                      {r.ok ? r.warnings.map((w) => <p key={w} className={w.includes("DISAGREES") ? "font-medium text-incorrect" : ""}>{w}</p>) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
