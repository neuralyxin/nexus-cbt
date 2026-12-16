"use client";

import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useMemo, useState } from "react";
import { Bi, T } from "@/components/ui/bi";
import { Card, CardHeader } from "@/components/ui/card";
import { StatBlock } from "@/components/ui/stat-block";
import { useSyllabusVersion } from "@/components/syllabus-provider";
import { getChapter } from "@/data/syllabus";
import { cn } from "@/lib/cn";
import { useLang } from "@/lib/i18n/use-lang";
import type { AttemptResult, GroupStat } from "@/lib/scoring";
import type { Bilingual } from "@/lib/types";
import { fmtTime } from "./types";

type Level = "subject" | "chapter" | "topic";

function nameOf(level: Level, id: string, t: (k: string) => Bilingual): Bilingual {
  if (level === "subject") return t(`subject.${id}`);
  if (level === "chapter") return getChapter(id)?.name ?? { en: id, hi: id };
  const chapterId = id.split("-").slice(0, 2).join("-");
  return getChapter(chapterId)?.topics.find((x) => x.id === id)?.name ?? { en: id, hi: id };
}

export function Breakdown({ result, onJumpToQuestion }: { result: AttemptResult; onJumpToQuestion: (position: number) => void }) {
  useSyllabusVersion();
  const { t, str } = useLang();
  const [level, setLevel] = useState<Level>("chapter");
  const rows: GroupStat[] = level === "subject" ? result.bySubject : level === "chapter" ? result.byChapter : result.byTopic;
  const sorted = useMemo(() => [...rows].sort((a, b) => (a.accuracyOnAttempted ?? 2) - (b.accuracyOnAttempted ?? 2)), [rows]);
  const tot = result.totals;
  const qCount = tot.correct + tot.incorrect + tot.partial + tot.skipped;
  const avg = qCount > 0 ? Math.round(tot.timeSpentSec / qCount) : 0;
  const target = qCount > 0 ? Math.round(tot.targetSec / qCount) : 0;
  const guessPositions = result.questions.filter((q) => q.fastWrong).map((q) => q.position);

  return (
    <Card labelledBy="breakdown-title" className="space-y-6">
      <CardHeader title={<T k="res.breakdown.title" />} titleId="breakdown-title" className="mb-0" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatBlock
          label={<T k="res.stat.accAttempted" />}
          value={tot.accuracyOnAttempted === null ? "—" : `${Math.round(tot.accuracyOnAttempted * 100)}%`}
          detail={<T k="res.stat.accAttemptedNote" v={{ correct: tot.correct, attempted: tot.attempted }} />}
        />
        <StatBlock
          label={<T k="res.stat.accOverall" />}
          value={tot.accuracyOverall === null ? "—" : `${Math.round(tot.accuracyOverall * 100)}%`}
          detail={<T k="res.stat.accOverallNote" v={{ total: qCount }} />}
        />
        <StatBlock
          label={<T k="res.stat.time" />}
          value={fmtTime(avg)}
          detail={<T k="res.stat.timeTarget" v={{ target: fmtTime(target) }} />}
          delta={
            target > 0
              ? {
                  direction: avg <= target ? "down" : "up",
                  good: avg <= target * 1.1,
                  text: <T k={avg <= target ? "res.stat.timeUnder" : "res.stat.timeOver"} v={{ sec: Math.abs(avg - target) }} />,
                }
              : undefined
          }
        />
      </div>

      <div>
        <ToggleGroup.Root type="single" value={level} onValueChange={(v) => v && setLevel(v as Level)} aria-label={str("res.breakdown.by")} className="mb-3 inline-flex rounded-xl border border-border bg-surface-raised p-0.5">
          {(["subject", "chapter", "topic"] as const).map((l) => (
            <ToggleGroup.Item key={l} value={l} className="min-h-11 rounded-[10px] px-4 text-sm font-medium text-secondary transition-colors duration-150 ease-out hover:text-primary data-[state=on]:bg-surface data-[state=on]:text-primary data-[state=on]:shadow-[inset_0_0_0_1px_var(--border-strong)]">
              <T k={`res.level.${l}`} />
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>

        <p className="sr-only">
          {str("res.breakdown.summary", { n: sorted.length, lowest: sorted[0] ? `${nameOf(level, sorted[0].id, t).en} ${Math.round((sorted[0].accuracyOnAttempted ?? 0) * 100)}%` : "-" })}
        </p>
        <div role="region" aria-label={str("res.breakdown.tableRegion")} tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm tabular-nums">
            <caption className="sr-only">{str("res.breakdown.caption")}</caption>
            <thead className="bg-surface-raised text-xs text-secondary">
              <tr>
                <th scope="col" className="px-3 py-3 font-medium"><T k={`res.level.${level}`} /></th>
                <th scope="col" className="min-w-[170px] px-3 py-3 font-medium"><T k="res.col.accuracy" /></th>
                <th scope="col" className="px-3 py-3 font-medium"><T k="res.col.counts" /></th>
                <th scope="col" className="px-3 py-3 font-medium"><T k="res.col.marks" /></th>
                <th scope="col" className="px-3 py-3 font-medium"><T k="res.col.time" /></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((g) => {
                const acc = g.accuracyOnAttempted;
                return (
                  <tr key={g.id} className="border-t border-border align-top">
                    <th scope="row" className="px-3 py-3 font-normal text-primary"><Bi text={nameOf(level, g.id, t)} /></th>
                    <td className="px-3 py-3">
                      {acc === null ? (
                        <span className="text-xs text-secondary"><T k="res.noneAttempted" /></span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div role="progressbar" aria-label={str("weak.accuracyAria", { pct: Math.round(acc * 100) })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(acc * 100)} className="h-2 min-w-[70px] flex-1 overflow-hidden rounded-full bg-surface-raised">
                            <div className={cn("h-full rounded-full", acc >= 0.75 ? "bg-correct" : acc >= 0.5 ? "bg-review" : "bg-incorrect")} style={{ width: `${acc * 100}%` }} />
                          </div>
                          <span className="w-10 text-right font-medium text-primary">{Math.round(acc * 100)}%</span>
                        </div>
                      )}
                      {g.attempted > 0 && g.attempted < 3 ? <p className="mt-1 text-xs text-muted"><T k="res.fewQuestions" v={{ n: g.attempted }} /></p> : null}
                    </td>
                    <td className="px-3 py-3 text-secondary"><T k="res.counts" v={{ correct: g.correct, incorrect: g.incorrect, skipped: g.skipped }} /></td>
                    <td className="px-3 py-3 text-secondary">{g.marks}/{g.maxMarks}</td>
                    <td className="px-3 py-3 text-secondary">{fmtTime(g.timeSpentSec)} <span className="text-muted">/ {fmtTime(g.targetSec)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-surface-raised p-4">
        <h3 className="text-base font-semibold text-primary"><T k="res.guess.title" /></h3>
        {guessPositions.length === 0 ? (
          <p className="mt-1 text-sm text-secondary"><T k="res.guess.none" /></p>
        ) : (
          <>
            <p className="mt-1 text-sm text-secondary"><T k="res.guess.some" v={{ count: guessPositions.length, pct: result.guessing.thresholdPct }} /></p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {guessPositions.map((p) => (
                <li key={p}>
                  <button type="button" onClick={() => onJumpToQuestion(p)} aria-label={str("res.goToQuestion", { n: p + 1 })} className="min-h-11 min-w-11 rounded-xl border border-border-strong bg-surface px-3 text-sm tabular-nums text-primary hover:bg-surface-hover">
                    {p + 1}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}
