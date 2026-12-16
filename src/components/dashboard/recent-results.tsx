"use client";

import Link from "next/link";
import { useLang } from "@/lib/i18n/use-lang";
import { Bi, T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ArrowRightIcon, CheckIcon } from "@/components/ui/icons";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import type { RecentResult } from "@/lib/types";

export function RecentResults({ results, className }: { results: RecentResult[]; className?: string }) {
  const { mode, str } = useLang();
  const dateLocale = mode === "hi" ? "hi-IN" : "en-IN";
  const fmt = new Intl.DateTimeFormat(dateLocale, { day: "numeric", month: "short" });

  return (
    <Card labelledBy="recent-title" className={className}>
      <CardHeader title={<T k="recent.title" />} titleId="recent-title" />
      {results.length === 0 ? (
        <EmptyState
          icon={<CheckIcon size={24} />}
          title={<T k="recent.empty.title" />}
          body={<T k="recent.empty.body" />}
          action={
            <ButtonLink variant="secondary" href="/tests/new">
              <T k="quick.build" />
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {results.map((r) => {
            const pct = r.total > 0 ? Math.round((r.score / r.total) * 100) : null;
            return (
              <li key={r.id}>
                <Link
                  href={`/attempts/${r.id}/results`}
                  aria-label={pct === null ? undefined : str("recent.openAria", { title: r.title.en, score: r.score, total: r.total })}
                  className={cn("group flex h-full min-h-11 flex-col gap-3 rounded-xl border border-border bg-surface-raised p-4 transition-colors duration-150 ease-out hover:bg-surface-hover")}
                >
                  {pct !== null && <p className="flex items-baseline gap-1 tabular-nums">
                    <span className="text-3xl font-semibold text-primary">{r.score}</span>
                    <span className="text-sm text-secondary">/ {r.total}</span>
                    <span className="ml-auto text-sm font-medium text-secondary">{pct}%</span>
                  </p>}
                  <p className="text-sm text-primary">
                    <Bi text={r.title} />
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-2">
                    <Chip>
                      <PatternLabel pattern={r.pattern} />
                    </Chip>
                    <span className="text-xs text-muted tabular-nums">{fmt.format(r.takenAt)}</span>
                    <span className="ml-auto text-secondary transition-transform duration-150 ease-out group-hover:translate-x-0.5">
                      <ArrowRightIcon size={16} />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function PatternLabel({ pattern }: { pattern: RecentResult["pattern"] }) {
  const { t } = useLang();
  return <Bi text={t(`pattern.${pattern}`)} inline />;
}

export function RecentResultsSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className} aria-busy="true">
      <Skeleton className="mb-4 h-7 w-40" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    </Card>
  );
}
