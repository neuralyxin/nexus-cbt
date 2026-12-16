"use client";

import { useCallback, useEffect, useState } from "react";
import { Bi, T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ArrowRightIcon, CheckIcon, SparkIcon, TrendingIcon } from "@/components/ui/icons";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { useSyllabusVersion } from "@/components/syllabus-provider";
import { getChapter } from "@/data/syllabus";
import type { InsightData } from "@/lib/insights-types";

function testHref(a: { chapterId: string; topicIds: string[]; count: number }): string {
  const ch = getChapter(a.chapterId);
  const p = new URLSearchParams({ subject: ch?.subject ?? "physics", chapter: a.chapterId, count: String(a.count) });
  if (a.topicIds[0]) p.set("topic", a.topicIds[0]);
  return `/tests/new?${p.toString()}`;
}

export function InsightsPanel({ attemptId, hasData }: { attemptId: string; hasData: boolean }) {
  useSyllabusVersion();
  const [data, setData] = useState<InsightData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const res = await fetch(`/api/attempts/${attemptId}/insights`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setData(((await res.json()) as { insights: InsightData }).insights);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [attemptId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card labelledBy="insights-title" className="space-y-6">
      <CardHeader title={<T k="res.ins.title" />} titleId="insights-title" className="mb-0" />

      {state === "loading" ? (
        <div aria-busy="true" role="status" className="space-y-3">
          <p className="text-sm text-secondary"><T k="res.ins.loading" /></p>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : null}

      {state === "error" ? <ErrorState title={<T k="error.title" />} body={<T k="error.body" />} retryLabel={<T k="error.retry" />} onRetry={() => void load()} /> : null}

      {state === "ready" && data ? (
        !hasData || (data.focus.length === 0 && data.strengths.length === 0) ? (
          <p className="rounded-xl border border-dashed border-border-strong p-4 text-sm text-secondary"><T k="res.ins.empty" /></p>
        ) : (
          <>
            {data.strengths.length > 0 ? (
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-primary"><CheckIcon size={18} className="text-correct" /><T k="res.ins.strengths" /></h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {data.strengths.map((s) => (
                    <li key={s.chapterId} className="rounded-xl border border-border bg-surface-raised p-4">
                      <p className="font-medium text-primary"><Bi text={s.title} /></p>
                      <p className="mt-1 text-sm text-secondary"><Bi text={s.evidence} /></p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {data.focus.length > 0 ? (
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-primary"><TrendingIcon size={18} /><T k="res.ins.focus" /></h3>
                <ol className="space-y-3">
                  {data.focus.map((f, i) => (
                    <li key={f.chapterId} className="rounded-xl border border-border bg-surface-raised p-4">
                      <div className="flex items-start gap-3">
                        <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border-strong text-sm font-semibold tabular-nums">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-primary"><Bi text={f.title} /></p>
                          <p className="mt-0.5 text-xs text-muted"><T k="res.ins.ncert" v={{ cls: f.ncertRef.class, ch: f.ncertRef.chapter }} inline /></p>
                          <p className="mt-2 text-sm text-secondary"><Bi text={f.evidence} /></p>
                          <p className="mt-2 text-sm text-primary"><Bi text={f.whatToRevise} /></p>
                          <ButtonLink variant="secondary" href={testHref(f.action)} className="mt-3 h-auto py-2 text-left">
                            <T k="res.ins.startFocused" v={{ count: f.action.count }} />
                            <ArrowRightIcon size={16} className="shrink-0" />
                          </ButtonLink>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}

            {data.plan.length > 0 ? (
              <section>
                <h3 className="mb-3 text-base font-semibold text-primary"><T k="res.ins.plan" /></h3>
                <ol className="space-y-2">
                  {data.plan.map((d) => (
                    <li key={d.day} className="flex gap-3 rounded-xl border border-border bg-surface-raised p-3">
                      <span className="w-14 shrink-0 text-sm font-semibold tabular-nums text-primary"><T k="res.ins.day" v={{ n: d.day }} inline /></span>
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="text-primary"><Bi text={d.task} /></p>
                        <p className="mt-1 text-xs text-muted tabular-nums"><T k="res.ins.minutes" v={{ n: d.minutes }} inline /></p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}

            {data.next ? (
              <section className="rounded-xl border border-border-strong bg-surface-raised p-4">
                <h3 className="flex items-center gap-2 text-base font-semibold text-primary"><SparkIcon size={18} /><T k="res.ins.next" /></h3>
                <p className="mt-1 text-sm text-secondary"><Bi text={data.next.reason} /></p>
                <ButtonLink variant="primary" href={testHref(data.next)} className="mt-3">
                  <T k="res.ins.startNext" v={{ count: data.next.count }} />
                  <ArrowRightIcon size={16} />
                </ButtonLink>
              </section>
            ) : null}

            <p className="text-xs text-muted"><T k={data.source === "ai" ? "res.ins.aiNote" : "res.ins.rulesNote"} /></p>
          </>
        )
      ) : null}
    </Card>
  );
}
