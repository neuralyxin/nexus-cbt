"use client";

import { Bi, T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { SUBJECT_TEXT_CLASS } from "@/components/ui/chip";
import { ArrowRightIcon, SparkIcon, TrendingIcon } from "@/components/ui/icons";
import { StackedBar } from "@/components/ui/stacked-bar";
import { StatBlock, type Delta } from "@/components/ui/stat-block";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { MistakeType, WeaknessData } from "@/lib/types";
import { WeaknessTable } from "./weakness-table";

const MISTAKE_COLOR: Record<MistakeType, string> = {
  conceptual: "var(--mistake-conceptual)",
  calculation: "var(--mistake-calculation)",
  misread: "var(--mistake-misread)",
  time: "var(--mistake-time)",
  skipped: "var(--mistake-skipped)",
};

function delta(value: number | null, up: string, down: string, goodWhenUp: boolean): Delta | undefined {
  if (value === null) return undefined;
  const direction = value > 0 ? "up" : value < 0 ? "down" : "flat";
  return {
    direction,
    good: direction === "flat" ? true : (direction === "up") === goodWhenUp,
    text: <T k={direction === "flat" ? "weak.delta.flat" : direction === "up" ? up : down} v={{ n: Math.abs(value) }} />,
  };
}

export function WeaknessAnalysis({ data, className }: { data: WeaknessData; className?: string }) {
  const { t, str } = useLang();
  const { summary, mistakes, actions } = data;
  const totalMistakes = mistakes.reduce((sum, m) => sum + m.count, 0);
  const mistakeSummary = str("weak.mistakes.summary", {
    total: totalMistakes,
    breakdown: mistakes.map((m) => `${m.count} ${str(`mistake.${m.type}`)}`).join(", "),
  });

  return (
    <Card labelledBy="weakness-title" className={cn("space-y-6", className)}>
      <CardHeader title={<T k="weak.title" />} titleId="weakness-title" className="mb-0" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatBlock
          label={<T k="weak.stat.accuracy" />}
          value={`${summary.accuracy.value}%`}
          delta={delta(summary.accuracy.delta, "weak.delta.ptsUp", "weak.delta.ptsDown", true)}
        />
        <StatBlock
          label={<T k="weak.stat.time" />}
          value={summary.avgSec.value}
          unit={<T k="weak.unitSec" inline />}
          detail={<T k="weak.stat.target" v={{ n: summary.avgSec.targetSec }} />}
          delta={delta(summary.avgSec.delta, "weak.delta.slower", "weak.delta.faster", false)}
        />
        <StatBlock
          label={<T k="weak.stat.attempted" />}
          value={summary.attempted.value}
          detail={<T k="weak.stat.week" />}
          delta={delta(summary.attempted.delta, "weak.delta.moreUp", "weak.delta.moreDown", true)}
        />
      </div>

      <div>
        <h3 className="mb-3 text-base font-semibold text-primary">
          <T k="weak.chapters.title" />
        </h3>
        <WeaknessTable chapters={data.chapters} />
      </div>

      {totalMistakes > 0 && <div>
        <h3 className="mb-3 text-base font-semibold text-primary">
          <T k="weak.mistakes.title" />
        </h3>
        <StackedBar
          summary={mistakeSummary}
          tableToggleLabel={<T k="weak.viewTable" />}
          labelHeader={<T k="weak.col.type" />}
          countHeader={<T k="weak.col.count" />}
          shareHeader={<T k="weak.col.share" />}
          segments={mistakes.map((m) => ({
            id: m.type,
            value: m.count,
            color: MISTAKE_COLOR[m.type],
            label: <Bi text={t(`mistake.${m.type}`)} />,
          }))}
        />
      </div>}

      {actions.length > 0 && <div>
        <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-primary">
          <SparkIcon size={18} />
          <T k="weak.actions.title" />
        </h3>
        <ol className="space-y-3">
          {actions.map((a, i) => (
            <li key={a.id} className="flex gap-3 rounded-xl border border-border bg-surface-raised p-4">
              <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border border-border-strong text-sm font-semibold tabular-nums", SUBJECT_TEXT_CLASS[a.subject])}>
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-primary">
                  <Bi text={a.title} />
                </p>
                <p className="mt-1 text-xs text-secondary">
                  <Bi text={a.reference} />
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-xs text-muted">
                  <TrendingIcon size={14} className="mt-[3px] shrink-0" />
                  <Bi text={a.evidence} />
                </p>
                <ButtonLink variant="secondary" href={a.href} className="mt-3 h-auto py-2 text-left">
                  <Bi text={a.cta} />
                  <ArrowRightIcon size={16} className="shrink-0" />
                </ButtonLink>
              </div>
            </li>
          ))}
        </ol>
      </div>}
    </Card>
  );
}

export function WeaknessEmpty({ className }: { className?: string }) {
  return (
    <Card labelledBy="weakness-title" className={className}>
      <CardHeader title={<T k="weak.title" />} titleId="weakness-title" />
      <EmptyState
        icon={<TrendingIcon size={24} />}
        title={<T k="weak.empty.title" />}
        body={<T k="weak.empty.body" />}
        action={
          <ButtonLink variant="primary" href="/tests/new">
            <T k="quick.build" />
          </ButtonLink>
        }
      />
    </Card>
  );
}

export function WeaknessSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("space-y-6", className)} aria-busy="true">
      <Skeleton className="h-7 w-48" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-24 w-full" />
    </Card>
  );
}
