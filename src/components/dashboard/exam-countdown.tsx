"use client";

import { useEffect, useState } from "react";
import { Bi, T } from "@/components/ui/bi";
import { Card, CardHeader } from "@/components/ui/card";
import { CalendarIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { todayKey, useStored } from "@/lib/use-stored";
import type { ExamTarget } from "@/lib/types";

type Dates = Partial<Record<ExamTarget, string>>;

const isDates = (v: unknown): v is Dates => typeof v === "object" && v !== null && !Array.isArray(v);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Whole calendar days from today to `iso`, both read as local midnight. Negative once passed. */
export function daysUntil(iso: string, today = todayKey()): number {
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = iso.split("-").map(Number);
  const a = Date.UTC(y1 ?? 0, (m1 ?? 1) - 1, d1 ?? 1);
  const b = Date.UTC(y2 ?? 0, (m2 ?? 1) - 1, d2 ?? 1);
  return Math.round((b - a) / 86_400_000);
}

export function ExamCountdown({ targets, className }: { targets: ExamTarget[]; className?: string }) {
  const { t } = useLang();
  const [dates, setDates, hydrated] = useStored<Dates>("nexus.examDates.v1", {}, isDates);
  const [selected, setSelected] = useState<ExamTarget>(targets[0] ?? "NEET");
  const [today, setToday] = useState<string | null>(null);

  // Read the date after mount, and refresh it if the tab stays open past midnight.
  useEffect(() => {
    setToday(todayKey());
    const id = window.setInterval(() => setToday(todayKey()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // The profile can change which exams are targeted.
  useEffect(() => {
    if (!targets.includes(selected)) setSelected(targets[0] ?? "NEET");
  }, [targets, selected]);

  const iso = dates[selected];
  const days = iso && today ? daysUntil(iso, today) : null;

  return (
    <Card labelledBy="exam-title" className={className}>
      <CardHeader title={<T k="exam.title" />} titleId="exam-title" />

      <div className="space-y-4">
        {targets.length > 1 ? (
          <div>
            <label htmlFor="exam-which" className="mb-1 block text-xs text-secondary">
              <T k="exam.which" />
            </label>
            <select
              id="exam-which"
              value={selected}
              onChange={(e) => setSelected(e.target.value as ExamTarget)}
              className="min-h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-sm text-primary"
            >
              {targets.map((x) => (
                <option key={x} value={x}>
                  {t(`pattern.${x}`).en} · {t(`pattern.${x}`).hi}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div aria-live="polite" className="min-h-[88px]">
          {!hydrated || today === null ? (
            <Skeleton className="h-20 w-full" />
          ) : days === null ? (
            <p className="flex items-start gap-3 text-sm text-secondary">
              <CalendarIcon size={24} className="shrink-0 text-brand" />
              <Bi text={t("exam.setPrompt")} />
            </p>
          ) : days < 0 ? (
            <p className="text-sm text-secondary">
              <Bi text={t("exam.passed")} />
            </p>
          ) : days === 0 ? (
            <p className="text-xl font-semibold text-primary">
              <Bi text={t("exam.today")} />
            </p>
          ) : (
            <div>
              <p className="flex items-baseline gap-2 tabular-nums">
                <span className="text-3xl font-semibold text-primary">{days}</span>
                <span className="text-sm text-secondary">
                  <T k="exam.daysLeft" v={{ count: days }} />
                </span>
              </p>
              <p className="mt-1 text-sm text-secondary tabular-nums">
                <T k="exam.weeks" v={{ count: Math.ceil(days / 7) }} />
              </p>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="exam-date" className="mb-1 block text-xs text-secondary">
            <T k="exam.date" />
          </label>
          <input
            id="exam-date"
            type="date"
            value={iso ?? ""}
            min={today ?? undefined}
            onChange={(e) => {
              const v = e.target.value;
              // Browsers send "" while the date is half-typed; ignore until it is a full date.
              if (DATE_RE.test(v)) setDates((prev) => ({ ...prev, [selected]: v }));
              else if (v === "") setDates((prev) => ({ ...prev, [selected]: undefined }));
            }}
            className="min-h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-sm text-primary [color-scheme:dark]"
          />
          <p className="mt-2 text-xs text-muted">
            <T k="exam.note" />
          </p>
        </div>
      </div>
    </Card>
  );
}

export function ExamCountdownSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className} aria-busy="true">
      <Skeleton className="mb-4 h-7 w-44" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="mt-4 h-11 w-full" />
    </Card>
  );
}
