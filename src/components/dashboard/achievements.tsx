"use client";

import { Bi, T } from "@/components/ui/bi";
import { Card, CardHeader } from "@/components/ui/card";
import { CheckIcon, FlameIcon, LockIcon, SparkIcon, TrendingIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { DashboardData } from "@/lib/types";

interface Achievement {
  id: string;
  icon: React.ReactNode;
  value: number;
  goal: number;
  hasEvidence: boolean;
}

function buildAchievements(data: DashboardData): Achievement[] {
  const chapters = data.subjects.reduce((sum, s) => sum + s.chaptersPracticed, 0);
  const accuracy = data.weakness?.summary.accuracy.value;
  return [
    { id: "week", icon: <FlameIcon size={20} />, value: data.streak.current, goal: 7, hasEvidence: true },
    { id: "run", icon: <FlameIcon size={20} />, value: data.streak.current, goal: 21, hasEvidence: true },
    { id: "chapters", icon: <SparkIcon size={20} />, value: chapters, goal: 20, hasEvidence: true },
    { id: "tests", icon: <CheckIcon size={20} />, value: data.recent.length, goal: 5, hasEvidence: true },
    { id: "accuracy", icon: <TrendingIcon size={20} />, value: accuracy ?? 0, goal: 65, hasEvidence: accuracy !== undefined },
  ];
}

export function Achievements({ data, className }: { data: DashboardData; className?: string }) {
  const { t, str } = useLang();
  const items = buildAchievements(data);

  return (
    <Card labelledBy="ach-title" className={className}>
      <CardHeader title={<T k="ach.title" />} titleId="ach-title" />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((a) => {
          const earned = a.hasEvidence && a.value >= a.goal;
          const shown = Math.min(a.value, a.goal);
          return (
            <li key={a.id} className={cn("flex flex-col gap-2 rounded-xl border p-4", earned ? "border-border-strong bg-surface-raised" : "border-border bg-surface")}>
              <div className="flex items-center justify-between">
                <span className={cn("rounded-lg p-2", earned ? "bg-surface text-maths" : "bg-surface-raised text-muted")}>{earned ? a.icon : <LockIcon size={20} />}</span>
                <span className={cn("text-xs", earned ? "text-correct" : "text-secondary")}>
                  {!a.hasEvidence ? <T k="ach.noData" /> : earned ? <T k="ach.earned" /> : <T k="ach.progress" v={{ done: shown, total: a.goal }} />}
                </span>
              </div>
              <p className="font-medium text-primary">
                <Bi text={t(`ach.${a.id}.title`)} />
              </p>
              <p className="text-xs text-secondary">
                <Bi text={t(`ach.${a.id}.desc`)} />
              </p>
              <div
                role="progressbar"
                aria-label={str(`ach.${a.id}.title`)}
                aria-valuemin={0}
                aria-valuemax={a.goal}
                aria-valuenow={shown}
                className="mt-auto h-1.5 overflow-hidden rounded-full bg-surface-raised"
              >
                <div className={cn("h-full rounded-full", earned ? "bg-correct" : "bg-brand")} style={{ width: `${a.hasEvidence ? (shown / a.goal) * 100 : 0}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function AchievementsSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className} aria-busy="true">
      <Skeleton className="mb-4 h-7 w-40" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
    </Card>
  );
}
