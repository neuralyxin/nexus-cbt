"use client";

import { Bi, T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { CheckIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import { todayKey, useStored } from "@/lib/use-stored";
import type { ActionRec, SubjectStat } from "@/lib/types";

interface PlanItem {
  id: string;
  subject: ActionRec["subject"];
  title: ActionRec["title"];
  reference: ActionRec["reference"] | null;
  cta: ActionRec["cta"];
  href: string;
}

interface DoneState {
  date: string;
  ids: string[];
}

const isDone = (v: unknown): v is DoneState => typeof v === "object" && v !== null && typeof (v as DoneState).date === "string" && Array.isArray((v as DoneState).ids);

export function TodaysPlan({ actions, subjects, className }: { actions: ActionRec[] | null; subjects: SubjectStat[]; className?: string }) {
  const { t, str } = useLang();
  const [saved, setSaved, hydrated] = useStored<DoneState>("nexus.plan.v1", { date: todayKey(), ids: [] }, isDone);
  // Yesterday's ticks never carry over.
  const done = new Set(saved.date === todayKey() ? saved.ids : []);

  const items: PlanItem[] = actions
    ? actions.map((a) => ({ id: a.id, subject: a.subject, title: a.title, reference: a.reference, cta: a.cta, href: a.href }))
    : subjects.map((s) => ({
        id: `starter-${s.subject}`,
        subject: s.subject,
        title: t("plan.starter", { subject: t(`subject.${s.subject}`) }),
        reference: t("plan.starterRef"),
        cta: t("subject.start"),
        href: `/tests/new?subject=${s.subject}&count=10`,
      }));

  const toggle = (id: string) =>
    setSaved((prev) => {
      const current = new Set(prev.date === todayKey() ? prev.ids : []);
      if (current.has(id)) current.delete(id);
      else current.add(id);
      return { date: todayKey(), ids: [...current] };
    });

  const doneCount = items.filter((i) => done.has(i.id)).length;
  const allDone = items.length > 0 && doneCount === items.length;

  return (
    <Card labelledBy="plan-title" className={className}>
      <CardHeader
        title={<T k="plan.title" />}
        titleId="plan-title"
        action={
          <p className="shrink-0 pt-1 text-sm tabular-nums text-secondary">
            <T k="plan.progress" v={{ done: doneCount, total: items.length }} />
          </p>
        }
      />
      <div
        role="progressbar"
        aria-label={str("plan.progress", { done: doneCount, total: items.length })}
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={doneCount}
        className="mb-4 h-1.5 overflow-hidden rounded-full bg-surface-raised"
      >
        <div className="h-full rounded-full bg-brand transition-[width] duration-200 ease-out" style={{ width: `${items.length ? (doneCount / items.length) * 100 : 0}%` }} />
      </div>

      <ul className="space-y-3">
        {items.map((item) => {
          const checked = hydrated && done.has(item.id);
          return (
            <li key={item.id} className="flex items-start gap-3 rounded-xl border border-border bg-surface-raised p-3">
              <label className="relative flex size-11 shrink-0 cursor-pointer items-center justify-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand">
                <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggle(item.id)} aria-label={str("plan.markDone", { title: item.title })} />
                <span aria-hidden="true" className={cn("flex size-6 items-center justify-center rounded-md border-2 transition-colors duration-150 ease-out", checked ? "border-brand bg-brand text-bg" : "border-border-strong")}>
                  {checked ? <CheckIcon size={16} strokeWidth={3} /> : null}
                </span>
              </label>
              <div className="min-w-0 flex-1">
                <p className={cn("font-medium", checked ? "text-secondary line-through" : "text-primary")}>
                  <Bi text={item.title} />
                </p>
                {item.reference ? (
                  <p className="mt-1 text-xs text-secondary">
                    <Bi text={item.reference} />
                  </p>
                ) : null}
                <ButtonLink variant="ghost" href={item.href} className="-ml-3 mt-1 h-auto py-2 text-left">
                  <Bi text={item.cta} inline />
                </ButtonLink>
              </div>
            </li>
          );
        })}
      </ul>

      {allDone ? (
        <p role="status" className="mt-4 rounded-xl bg-surface-raised p-3 text-sm text-correct">
          <T k="plan.allDone" />
        </p>
      ) : null}
    </Card>
  );
}

export function TodaysPlanSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className} aria-busy="true">
      <Skeleton className="mb-4 h-7 w-40" />
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    </Card>
  );
}
