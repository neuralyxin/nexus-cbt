"use client";

import { Bi, T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowRightIcon, PlayIcon, SparkIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { InProgressTest } from "@/lib/types";

export function QuickStart({ inProgress, className }: { inProgress: InProgressTest | null; className?: string }) {
  const { str } = useLang();
  return (
    <Card labelledBy="quick-title" className={cn("flex flex-col gap-4", className)}>
      {inProgress ? (
        <div className="rounded-xl border border-border-strong bg-surface-raised p-4">
          <p className="text-xs text-secondary">
            <T k="quick.continue" />
          </p>
          <p className="mt-1 font-medium text-primary">
            <Bi text={inProgress.title} />
          </p>
          <div
            role="progressbar"
            aria-label={str("quick.progressAria", { done: inProgress.answered, total: inProgress.total })}
            aria-valuemin={0}
            aria-valuemax={inProgress.total}
            aria-valuenow={inProgress.answered}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface"
          >
            <div className="h-full rounded-full bg-brand" style={{ width: `${(inProgress.answered / inProgress.total) * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-secondary tabular-nums">
            <T k="quick.answered" v={{ done: inProgress.answered, total: inProgress.total }} />
          </p>
          <ButtonLink variant="primary" href={`/attempts/${inProgress.id}`} className="mt-3">
            <PlayIcon size={16} />
            <T k="quick.resume" />
          </ButtonLink>
        </div>
      ) : null}

      <div className="mt-auto">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-surface-raised p-2.5 text-brand">
            <SparkIcon size={24} />
          </span>
          <div>
            <h2 id="quick-title" className="text-xl font-semibold text-primary">
              <T k="quick.title" />
            </h2>
            <p className="mt-1 text-sm text-secondary">
              <T k="quick.body" />
            </p>
          </div>
        </div>
        <ButtonLink variant={inProgress ? "secondary" : "primary"} size="lg" href="/tests/new" className="mt-4 w-full">
          <T k="quick.build" />
          <ArrowRightIcon size={18} />
        </ButtonLink>
      </div>
    </Card>
  );
}

export function QuickStartSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("flex flex-col gap-4", className)} aria-busy="true">
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-12 w-full" />
    </Card>
  );
}
