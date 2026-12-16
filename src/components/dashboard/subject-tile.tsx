"use client";

import { Bi, T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SUBJECT_BG_CLASS, SUBJECT_TEXT_CLASS } from "@/components/ui/chip";
import { SubjectIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { SubjectStat } from "@/lib/types";

export function SubjectTile({ stat, className }: { stat: SubjectStat; className?: string }) {
  const { t, str } = useLang();
  const { subject } = stat;
  const titleId = `subject-${subject}`;
  const progress = stat.chaptersTotal > 0 ? (stat.chaptersPracticed / stat.chaptersTotal) * 100 : 0;

  return (
    <Card labelledBy={titleId} className={cn("relative flex flex-col overflow-hidden", className)}>
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1", SUBJECT_BG_CLASS[subject])} />

      <div className="flex items-start gap-3">
        <span className={cn("rounded-xl bg-surface-raised p-2.5", SUBJECT_TEXT_CLASS[subject])}>
          <SubjectIcon subject={subject} size={24} />
        </span>
        <h3 id={titleId} className="min-w-0 flex-1 text-xl font-semibold text-primary">
          <Bi text={t(`subject.${subject}`)} />
        </h3>
        <div className="text-right tabular-nums">
          <p className="text-xl font-semibold text-primary">{stat.accuracy === null ? "—" : `${stat.accuracy}%`}</p>
          <p className="text-xs text-secondary">
            <T k="subject.accuracy" />
          </p>
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-secondary">
            <T k="subject.chapters" />
          </span>
          <span className="font-medium tabular-nums text-primary">
            {stat.chaptersPracticed}/{stat.chaptersTotal}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={str("subject.chaptersAria", { done: stat.chaptersPracticed, total: stat.chaptersTotal })}
          aria-valuemin={0}
          aria-valuemax={stat.chaptersTotal}
          aria-valuenow={stat.chaptersPracticed}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-raised"
        >
          <div className={cn("h-full rounded-full transition-[width] duration-200 ease-out", SUBJECT_BG_CLASS[subject])} style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted">
          {stat.lastPracticedDaysAgo === null ? <T k="subject.notStarted" /> : <T k="subject.lastPracticed" v={{ days: stat.lastPracticedDaysAgo }} />}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 pt-1">
        <ButtonLink variant="primary" href={`/tests/new?subject=${subject}`}>
          <T k="subject.start" />
        </ButtonLink>
      </div>
    </Card>
  );
}

export function SubjectTileSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("flex flex-col gap-4", className)} aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11" />
        <Skeleton className="h-6 w-32" />
      </div>
      <Skeleton className="h-2 w-full" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="mt-2 h-11 w-36" />
    </Card>
  );
}
