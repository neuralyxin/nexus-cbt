"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bi, T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { ChevronDownIcon } from "@/components/ui/icons";
import { useSyllabusVersion } from "@/components/syllabus-provider";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { SyllabusChapter } from "@/data/syllabus";

/** chapterId -> "all" for the whole chapter, or the chosen topic ids. A missing key means not selected. */
export type Selection = Record<string, "all" | string[]>;

/** Topics offered for selection; retired ones stay in the data (old questions use them) but are hidden here. */
const liveTopics = (c: SyllabusChapter) => c.topics.filter((t) => !t.retired);

function ChapterCheckbox({ checked, indeterminate, onChange, label }: { checked: boolean; indeterminate: boolean; onChange: () => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand">
      <input ref={ref} type="checkbox" checked={checked} onChange={onChange} aria-label={label} className="size-5 cursor-pointer accent-[var(--brand)]" />
    </label>
  );
}

export function ChapterTree({ chapters, selection, onChange }: { chapters: SyllabusChapter[]; selection: Selection; onChange: (next: Selection) => void }) {
  useSyllabusVersion();
  const { mode, pick, str } = useLang();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!q) return chapters;
    return chapters.filter((c) => {
      const hay = [c.name.en, c.name.hi, `ch ${c.num}`, `chapter ${c.num}`, String(c.num), ...liveTopics(c).flatMap((t) => [t.name.en, t.name.hi])].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [chapters, q]);

  const toggleChapter = (c: SyllabusChapter) => {
    const next = { ...selection };
    if (next[c.id]) delete next[c.id];
    else next[c.id] = "all";
    onChange(next);
  };

  const toggleTopic = (c: SyllabusChapter, topicId: string) => {
    const cur = selection[c.id];
    const all = liveTopics(c).map((t) => t.id);
    const chosen = new Set(cur === "all" ? all : (cur ?? []));
    if (chosen.has(topicId)) chosen.delete(topicId);
    else chosen.add(topicId);
    const next = { ...selection };
    if (chosen.size === 0) delete next[c.id];
    else if (chosen.size === all.length) next[c.id] = "all";
    else next[c.id] = [...chosen];
    onChange(next);
  };

  const selectedCount = Object.keys(selection).length;
  const classes = [...new Set(visible.map((c) => c.classLevel))].sort();

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="chapter-search" className="mb-1 block text-xs text-secondary">
            <T k="b.search" />
          </label>
          <input
            id="chapter-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={str("b.searchPlaceholder")}
            className="min-h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-base text-primary placeholder:text-muted"
          />
        </div>
        <Button variant="secondary" onClick={() => onChange(Object.fromEntries(visible.map((c) => [c.id, "all" as const])))}>
          <T k="b.selectAll" />
        </Button>
        <Button variant="ghost" onClick={() => onChange({})} disabled={selectedCount === 0}>
          <T k="b.clear" />
        </Button>
      </div>
      <p role="status" className="mt-2 text-sm tabular-nums text-secondary">
        <T k="b.chaptersSelected" v={{ count: selectedCount }} />
      </p>

      {visible.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border-strong p-4 text-sm text-secondary">
          <T k="b.noMatch" />
        </p>
      ) : (
        classes.map((cls) => (
          <section key={cls} aria-label={str("top.class", { n: cls })} className="mt-4">
            {classes.length > 1 ? (
              <h3 className="mb-2 text-sm font-semibold text-secondary">
                <T k="top.class" v={{ n: cls }} inline />
              </h3>
            ) : null}
            <ul className="space-y-2">
              {visible
                .filter((c) => c.classLevel === cls)
                .map((c) => {
                  const cur = selection[c.id];
                  const expanded = open.has(c.id) || (q !== "" && liveTopics(c).some((t) => `${t.name.en} ${t.name.hi}`.toLowerCase().includes(q)));
                  const partial = Array.isArray(cur);
                  const regionId = `topics-${c.id}`;
                  return (
                    <li key={c.id} className={cn("rounded-xl border bg-surface-raised", cur ? "border-border-strong" : "border-border")}>
                      <div className="flex items-center gap-1 pr-2">
                        <ChapterCheckbox checked={cur === "all"} indeterminate={partial} onChange={() => toggleChapter(c)} label={`${str("b.wholeChapter")}: ${pick(c.name)}`} />
                        <div className="min-w-0 flex-1 py-2">
                          <p className="text-sm text-primary">
                            <span className="mr-2 tabular-nums text-muted">
                              <T k="b.chShort" v={{ n: c.num }} inline />
                            </span>
                            <Bi text={c.name} />
                          </p>
                          {partial ? (
                            <p className="mt-0.5 text-xs text-secondary tabular-nums">
                              <T k="b.topicsOf" v={{ done: cur.length, total: liveTopics(c).length }} />
                            </p>
                          ) : null}
                        </div>
                        {liveTopics(c).length > 0 ? (
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={regionId}
                            aria-label={`${str("b.topics")}: ${pick(c.name)}`}
                            onClick={() =>
                              setOpen((prev) => {
                                const n = new Set(prev);
                                if (n.has(c.id)) n.delete(c.id);
                                else n.add(c.id);
                                return n;
                              })
                            }
                            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-secondary transition-colors duration-150 ease-out hover:bg-surface-hover hover:text-primary"
                          >
                            <ChevronDownIcon className={cn("transition-transform duration-150 ease-out", expanded && "rotate-180")} />
                          </button>
                        ) : (
                          <span className="px-2 text-xs text-muted">
                            <T k="b.chapterLevel" />
                          </span>
                        )}
                      </div>
                      {expanded && liveTopics(c).length > 0 ? (
                        <ul id={regionId} className="border-t border-border py-1 pl-6">
                          {liveTopics(c).map((t) => {
                            const on = cur === "all" || (Array.isArray(cur) && cur.includes(t.id));
                            return (
                              <li key={t.id} className="flex items-center gap-1">
                                <ChapterCheckbox checked={on} indeterminate={false} onChange={() => toggleTopic(c, t.id)} label={mode === "hi" ? t.name.hi : t.name.en} />
                                <span className="py-1 text-sm text-primary">
                                  <Bi text={t.name} />
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
