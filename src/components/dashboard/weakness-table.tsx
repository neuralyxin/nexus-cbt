"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Bi, T } from "@/components/ui/bi";
import { SubjectChip } from "@/components/ui/chip";
import { AlertIcon, ArrowDownIcon, ArrowUpIcon, CheckIcon, LockIcon, MinusIcon, SortIcon, TrendingIcon } from "@/components/ui/icons";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { ChapterStat } from "@/lib/types";

/** Below this many attempts an accuracy figure is too noisy to show. */
export const MIN_ATTEMPTS = 10;
const DEFAULT_ROWS = 6;

type Status = "focus" | "building" | "strong" | "locked";
type SortKey = "subject" | "chapter" | "accuracy" | "attempts" | "avgSec" | "trend" | "status";
type SortDir = "asc" | "desc";

export function statusOf(c: ChapterStat): Status {
  if (c.attempts < MIN_ATTEMPTS) return "locked";
  if (c.accuracy < 50) return "focus";
  if (c.accuracy < 75) return "building";
  return "strong";
}

const STATUS_ORDER: Record<Status, number> = { focus: 0, building: 1, strong: 2, locked: 3 };

const STATUS_STYLE: Record<Status, { text: string; bar: string; icon: ReactNode }> = {
  focus: { text: "text-incorrect", bar: "bg-incorrect", icon: <AlertIcon size={14} /> },
  building: { text: "text-review", bar: "bg-review", icon: <TrendingIcon size={14} /> },
  strong: { text: "text-correct", bar: "bg-correct", icon: <CheckIcon size={14} /> },
  locked: { text: "text-secondary", bar: "bg-skipped", icon: <LockIcon size={14} /> },
};

function compare(a: ChapterStat, b: ChapterStat, key: SortKey, dir: SortDir, name: (c: ChapterStat) => string): number {
  const sign = dir === "asc" ? 1 : -1;
  // Chapters without a reliable figure always sink to the bottom, whichever way we sort.
  const aLocked = statusOf(a) === "locked";
  const bLocked = statusOf(b) === "locked";
  if ((key === "accuracy" || key === "status" || key === "trend") && aLocked !== bLocked) return aLocked ? 1 : -1;

  switch (key) {
    case "subject":
      return sign * (a.subject.localeCompare(b.subject) || a.num - b.num);
    case "chapter":
      return sign * name(a).localeCompare(name(b));
    case "accuracy":
      return sign * (a.accuracy - b.accuracy);
    case "attempts":
      return sign * (a.attempts - b.attempts);
    case "avgSec":
      return sign * (a.avgSec - b.avgSec);
    case "trend":
      return sign * ((a.trend ?? 0) - (b.trend ?? 0));
    case "status":
      return sign * (STATUS_ORDER[statusOf(a)] - STATUS_ORDER[statusOf(b)] || a.accuracy - b.accuracy);
  }
}

/** Numbers and units stay single-language so the column doesn't wrap in "Both" mode. */
function TimeText({ sec }: { sec: number }) {
  const { str } = useLang();
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return <>{m > 0 ? str("weak.time.ms", { m, s }) : str("weak.time.s", { s })}</>;
}

function TrendCell({ value }: { value: number }) {
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-secondary">
        <MinusIcon size={14} />
        <T k="weak.trend.flat" />
      </span>
    );
  }
  const up = value > 0;
  return (
    <span className={cn("inline-flex items-center gap-1", up ? "text-correct" : "text-incorrect")}>
      {up ? <ArrowUpIcon size={14} /> : <ArrowDownIcon size={14} />}
      <T k={up ? "weak.trend.up" : "weak.trend.down"} v={{ n: Math.abs(value) }} />
    </span>
  );
}

export function WeaknessTable({ chapters }: { chapters: ChapterStat[] }) {
  const { t, str, pick } = useLang();
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "accuracy", dir: "asc" });
  const [expanded, setExpanded] = useState(false);

  const rows = useMemo(() => {
    const sorted = [...chapters].sort((a, b) => compare(a, b, sort.key, sort.dir, (c) => pick(c.name)));
    return expanded ? sorted : sorted.slice(0, DEFAULT_ROWS);
  }, [chapters, sort, expanded, pick]);

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const columns: Array<{ key: SortKey; label: string; className?: string }> = [
    { key: "subject", label: "weak.col.subject" },
    { key: "chapter", label: "weak.col.chapter", className: "min-w-[220px]" },
    { key: "accuracy", label: "weak.col.accuracy", className: "min-w-[180px]" },
    { key: "attempts", label: "weak.col.attempts" },
    { key: "avgSec", label: "weak.col.avgTime" },
    { key: "trend", label: "weak.col.trend" },
    { key: "status", label: "weak.col.status" },
  ];

  const hidden = chapters.length - DEFAULT_ROWS;

  return (
    <div>
      <div role="region" aria-label={str("weak.tableRegion")} tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm tabular-nums">
          <caption className="sr-only">{str("weak.tableCaption")}</caption>
          <thead className="bg-surface-raised text-xs text-secondary">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={sort.key === col.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                  className={cn("font-medium", col.className)}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className="flex min-h-11 w-full items-center gap-1 px-3 text-left transition-colors duration-150 ease-out hover:text-primary"
                  >
                    <T k={col.label} />
                    <span className={cn("shrink-0", sort.key === col.key ? "text-primary" : "text-muted")}>
                      {sort.key === col.key ? sort.dir === "asc" ? <ArrowUpIcon size={14} /> : <ArrowDownIcon size={14} /> : <SortIcon size={14} />}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const status = statusOf(c);
              const style = STATUS_STYLE[status];
              return (
                <tr key={c.id} className="border-t border-border align-top">
                  <td className="px-3 py-3">
                    <SubjectChip subject={c.subject}>
                      <Bi text={t(`subject.${c.subject}`)} inline />
                    </SubjectChip>
                  </td>
                  <th scope="row" className="px-3 py-3 font-normal">
                    <span className="block text-primary">
                      <Bi text={c.name} />
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      <T k="tests.chapterRef" v={{ cls: c.classLevel, num: c.num }} inline />
                    </span>
                  </th>
                  <td className="px-3 py-3">
                    {status === "locked" ? (
                      <span className="text-xs text-secondary">
                        <T k="weak.unlock" v={{ count: MIN_ATTEMPTS - c.attempts }} />
                      </span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div
                          role="progressbar"
                          aria-label={str("weak.accuracyAria", { pct: c.accuracy })}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={c.accuracy}
                          className="h-2 min-w-[80px] flex-1 overflow-hidden rounded-full bg-surface-raised"
                        >
                          <div className={cn("h-full rounded-full", style.bar)} style={{ width: `${c.accuracy}%` }} />
                        </div>
                        <span className="w-10 text-right font-medium text-primary">{c.accuracy}%</span>
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-secondary">{c.attempts}</td>
                  <td className="px-3 py-3 text-secondary">
                    <TimeText sec={c.avgSec} />
                  </td>
                  <td className="px-3 py-3">{status === "locked" || c.trend === null ? <span className="text-muted">—</span> : <TrendCell value={c.trend} />}</td>
                  <td className="px-3 py-3">
                    <span className={cn("inline-flex items-center gap-1.5", style.text)}>
                      {style.icon}
                      <T k={`weak.status.${status}`} inline />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-2 inline-flex min-h-11 items-center rounded-xl px-3 text-sm text-secondary transition-colors duration-150 ease-out hover:bg-surface-raised hover:text-primary"
        >
          <T k={expanded ? "weak.showFewer" : "weak.showAll"} v={{ count: chapters.length }} />
        </button>
      ) : null}
    </div>
  );
}
