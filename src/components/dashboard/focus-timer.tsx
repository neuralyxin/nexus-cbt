"use client";

import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useEffect, useRef, useState } from "react";
import { T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { todayKey, useStored } from "@/lib/use-stored";

const LENGTHS = [15, 25, 45] as const;
type Status = "idle" | "running" | "paused" | "done";

interface Sessions {
  date: string;
  count: number;
}
const isSessions = (v: unknown): v is Sessions => typeof v === "object" && v !== null && typeof (v as Sessions).date === "string" && typeof (v as Sessions).count === "number";

function format(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function FocusTimer({ className }: { className?: string }) {
  const { str } = useLang();
  const [minutes, setMinutes] = useState<(typeof LENGTHS)[number]>(25);
  const [status, setStatus] = useState<Status>("idle");
  const [remaining, setRemaining] = useState(25 * 60_000);
  const [sessions, setSessions] = useStored<Sessions>("nexus.focus.v1", { date: todayKey(), count: 0 }, isSessions);
  // Wall-clock end time, so a throttled background tab still finishes on time.
  const endAt = useRef(0);

  useEffect(() => {
    if (status !== "running") return;
    const tick = () => {
      const left = endAt.current - Date.now();
      if (left <= 0) {
        setRemaining(0);
        setStatus("done");
        setSessions((prev) => ({ date: todayKey(), count: (prev.date === todayKey() ? prev.count : 0) + 1 }));
      } else {
        setRemaining(left);
      }
    };
    const id = window.setInterval(tick, 250);
    tick();
    return () => window.clearInterval(id);
  }, [status, setSessions]);

  const total = minutes * 60_000;
  const start = () => {
    endAt.current = Date.now() + (status === "paused" ? remaining : total);
    if (status !== "paused") setRemaining(total);
    setStatus("running");
  };
  const pause = () => {
    setRemaining(Math.max(0, endAt.current - Date.now()));
    setStatus("paused");
  };
  const reset = () => {
    setStatus("idle");
    setRemaining(total);
  };
  const changeLength = (m: (typeof LENGTHS)[number]) => {
    setMinutes(m);
    setRemaining(m * 60_000);
    setStatus("idle");
  };

  const count = sessions.date === todayKey() ? sessions.count : 0;
  const time = format(remaining);

  return (
    <Card labelledBy="focus-title" className={className}>
      <CardHeader title={<T k="focus.title" />} titleId="focus-title" />
      <div className="flex flex-col items-center gap-4">
        <ProgressRing value={total - remaining} max={total} size={140} stroke={8} label={str("focus.ringAria", { time })} colorClass={status === "done" ? "stroke-correct" : "stroke-brand"}>
          <span className="text-3xl font-semibold text-primary">{time}</span>
        </ProgressRing>

        <ToggleGroup.Root
          type="single"
          value={String(minutes)}
          onValueChange={(v) => v && changeLength(Number(v) as (typeof LENGTHS)[number])}
          disabled={status === "running"}
          aria-label={str("focus.length")}
          className="inline-flex rounded-xl border border-border bg-surface-raised p-0.5"
        >
          {LENGTHS.map((m) => (
            <ToggleGroup.Item
              key={m}
              value={String(m)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] px-3 text-sm font-medium tabular-nums text-secondary transition-colors duration-150 ease-out hover:text-primary disabled:opacity-60 data-[state=on]:bg-surface data-[state=on]:text-primary data-[state=on]:shadow-[inset_0_0_0_1px_var(--border-strong)]"
            >
              <T k="focus.minutes" v={{ n: m }} />
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>

        <div className="flex gap-2">
          {status === "running" ? (
            <Button variant="secondary" onClick={pause}>
              <T k="focus.pause" />
            </Button>
          ) : (
            <Button variant="primary" onClick={start}>
              <T k={status === "paused" ? "focus.resume" : "focus.start"} />
            </Button>
          )}
          <Button variant="ghost" onClick={reset} disabled={status === "idle" && remaining === total}>
            <T k="focus.reset" />
          </Button>
        </div>

        {/* Announced once on completion only; per-second ticks would flood screen readers. */}
        <p role="status" className="min-h-[1.5rem] text-center text-sm text-correct">
          {status === "done" ? <T k="focus.done" /> : null}
        </p>
        <p className="text-xs text-muted tabular-nums">
          <T k="focus.sessions" v={{ count }} />
        </p>
      </div>
    </Card>
  );
}

export function FocusTimerSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className} aria-busy="true">
      <Skeleton className="mb-4 h-7 w-36" />
      <Skeleton className="mx-auto size-36 rounded-full" />
      <Skeleton className="mx-auto mt-4 h-11 w-40" />
    </Card>
  );
}
