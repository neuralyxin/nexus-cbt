"use client";

import { useEffect, useState } from "react";
import { Bi, T } from "@/components/ui/bi";
import { Card } from "@/components/ui/card";
import { CheckIcon, FlameIcon, SnowflakeIcon } from "@/components/ui/icons";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { DayState, StreakData } from "@/lib/types";

const MILESTONES = [7, 30, 100];
const SEEN_KEY = "nexus.milestone.v1";
const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** True once per milestone value; remembered so a reload doesn't celebrate again. */
function useMilestone(streak: number): boolean {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!MILESTONES.includes(streak)) return;
    try {
      if (window.localStorage.getItem(SEEN_KEY) === String(streak)) return;
      window.localStorage.setItem(SEEN_KEY, String(streak));
    } catch {
      // storage unavailable: celebrate this session only
    }
    setShow(true);
  }, [streak]);
  return show;
}

function DayCell({ index, state }: { index: number; state: DayState }) {
  const { t, str } = useLang();
  const key = DAY_KEYS[index] ?? "mon";
  const stateText = str(`streak.dayState.${state}`);
  const dayName = str(`streak.dayLong.${key}`);

  return (
    <li className="flex flex-col items-center gap-1.5" aria-label={`${dayName}: ${stateText}`}>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-9 items-center justify-center rounded-full border-2 transition-colors duration-150 ease-out",
          state === "done" && "border-brand bg-brand text-bg",
          state === "frozen" && "border-physics bg-surface-raised text-physics",
          state === "today" && "border-brand bg-transparent",
          (state === "missed" || state === "upcoming") && "border-border-strong bg-transparent",
        )}
      >
        {state === "done" ? <CheckIcon size={18} strokeWidth={2.5} /> : null}
        {state === "frozen" ? <SnowflakeIcon size={18} /> : null}
      </span>
      <span aria-hidden="true" className={cn("text-center text-xs tabular-nums", state === "today" ? "font-semibold text-primary" : "text-secondary")}>
        <Bi text={t(`streak.dayShort.${key}`)} />
      </span>
    </li>
  );
}

export function StreakCard({ data, className }: { data: StreakData; className?: string }) {
  const { t, str } = useLang();
  const celebrate = useMilestone(data.current);
  const remaining = data.goalTarget - data.goalDone;
  const goalMet = remaining <= 0;

  return (
    <Card labelledBy="streak-title" className={cn("flex flex-col gap-6", className)}>
      <h2 id="streak-title" className="sr-only">
        <T k="streak.title" />
      </h2>

      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-end gap-3">
            <span className="text-display font-semibold leading-none tabular-nums text-primary">{data.current}</span>
            <span className="pb-1 text-xl text-primary">
              <T k="streak.unit" v={{ count: data.current }} />
            </span>
          </p>
          <p className="mt-2 text-xs text-muted tabular-nums">
            <T k="streak.longest" v={{ count: data.longest }} />
          </p>
        </div>
        <span className={cn("rounded-2xl bg-surface-raised p-3 text-maths", celebrate && "animate-pop-in")}>
          <FlameIcon size={32} />
        </span>
      </div>

      {celebrate ? (
        <p role="status" className="animate-pop-in rounded-xl border border-border-strong bg-surface-raised px-4 py-3 text-sm text-primary">
          <T k={`streak.milestone.${data.current}`} />
        </p>
      ) : null}

      <div>
        <ol className="flex justify-between gap-1" aria-label={str("streak.weekLabel")}>
          {data.week.map((state, i) => (
            <DayCell key={DAY_KEYS[i]} index={i} state={state} />
          ))}
        </ol>
      </div>

      <div className="flex items-center gap-4 rounded-xl bg-surface-raised p-4">
        <ProgressRing
          value={Math.min(data.goalDone, data.goalTarget)}
          max={data.goalTarget}
          size={88}
          label={str("streak.goalAria", { done: data.goalDone, target: data.goalTarget })}
          colorClass={goalMet ? "stroke-correct" : "stroke-brand"}
        >
          <span className="text-xl font-semibold text-primary">
            {data.goalDone}/{data.goalTarget}
          </span>
        </ProgressRing>
        <div className="min-w-0">
          <p className="font-medium text-primary">
            <T k="streak.goalTitle" />
          </p>
          <p className="mt-0.5 text-sm text-primary tabular-nums">
            <T k="streak.goalProgress" v={{ done: data.goalDone, target: data.goalTarget }} />
          </p>
          <p className="mt-0.5 text-sm text-secondary">
            <T k={goalMet ? "streak.goalMet" : "streak.goalRemaining"} v={{ count: remaining }} />
          </p>
        </div>
      </div>

    </Card>
  );
}

export function StreakCardSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("flex flex-col gap-6", className)} aria-busy="true">
      <Skeleton className="h-16 w-40" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-10 w-2/3" />
    </Card>
  );
}
