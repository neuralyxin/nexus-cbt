"use client";

import * as Accordion from "@radix-ui/react-accordion";
import * as Tabs from "@radix-ui/react-tabs";
import { useEffect, useMemo, useState } from "react";
import { T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { CalendarIcon } from "@/components/ui/icons";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import type { UpcomingTest } from "@/lib/types";
import { TestRow } from "./test-row";

const DAY = 24 * 3_600_000;
const REMINDER_KEY = "nexus.reminders.v1";

type Range = "week" | "month";

/** Monday 00:00 of next week, local time. */
function endOfWeek(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const sinceMonday = (d.getDay() + 6) % 7;
  return d.getTime() + (7 - sinceMonday) * DAY;
}

function useReminders(): [Set<string>, (id: string) => void] {
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(REMINDER_KEY);
      if (raw) setIds(new Set(JSON.parse(raw) as string[]));
    } catch {
      // ignore unreadable storage
    }
  }, []);
  const toggle = (id: string) => {
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        window.localStorage.setItem(REMINDER_KEY, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };
  return [ids, toggle];
}

/** Re-renders every 30 s so countdowns and the Start button track the clock. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export function UpcomingTests({ tests, className }: { tests: UpcomingTest[]; className?: string }) {
  const now = useNow();
  const [range, setRange] = useState<Range>("week");
  const [reminders, toggleReminder] = useReminders();

  const open = useMemo(() => tests.filter((t) => t.windowEndsAt >= now).sort((a, b) => a.startsAt - b.startsAt), [tests, now]);
  const nextId = open.find((t) => t.startsAt > now)?.id;

  const inRange = (r: Range) => {
    const limit = r === "week" ? endOfWeek(now) : now + 30 * DAY;
    return open.filter((t) => t.startsAt < limit);
  };

  return (
    <Card labelledBy="upcoming-title" className={className}>
      <CardHeader title={<T k="tests.title" />} titleId="upcoming-title" />
      <Tabs.Root value={range} onValueChange={(v) => setRange(v as Range)}>
        <Tabs.List className="mb-4 inline-flex rounded-xl border border-border bg-surface-raised p-0.5">
          {(["week", "month"] as const).map((r) => (
            <Tabs.Trigger
              key={r}
              value={r}
              className="min-h-11 rounded-[10px] px-4 text-sm font-medium text-secondary transition-colors duration-150 ease-out hover:text-primary data-[state=active]:bg-surface data-[state=active]:text-primary data-[state=active]:shadow-[inset_0_0_0_1px_var(--border-strong)]"
            >
              <T k={`tests.tab.${r}`} />
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {(["week", "month"] as const).map((r) => {
          const rows = inRange(r);
          return (
            <Tabs.Content key={r} value={r} className={cn("outline-offset-4")}>
              {rows.length === 0 ? (
                <EmptyState
                  icon={<CalendarIcon size={24} />}
                  title={<T k="tests.empty.title" />}
                  body={<T k="tests.empty.body" />}
                  action={
                    <ButtonLink variant="secondary" href="/tests/new">
                      <T k="quick.build" />
                    </ButtonLink>
                  }
                />
              ) : (
                <Accordion.Root type="single" collapsible className="space-y-3">
                  {rows.map((test) => (
                    <TestRow key={test.id} test={test} now={now} isNext={test.id === nextId} reminderOn={reminders.has(test.id)} onToggleReminder={toggleReminder} />
                  ))}
                </Accordion.Root>
              )}
            </Tabs.Content>
          );
        })}
      </Tabs.Root>
    </Card>
  );
}

export function UpcomingTestsSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className} aria-busy="true">
      <Skeleton className="mb-4 h-7 w-48" />
      <Skeleton className="mb-4 h-11 w-52" />
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
    </Card>
  );
}
