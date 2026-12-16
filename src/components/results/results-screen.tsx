"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "@/components/account-provider";
import { LanguageToggle } from "@/components/dashboard/language-toggle";
import { Bi, T } from "@/components/ui/bi";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";
import { Breakdown } from "./breakdown";
import { InsightsPanel } from "./insights-panel";
import { ReviewList } from "./review-list";
import type { ResultsPayload } from "./types";

export function ResultsScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const { str } = useLang();
  const { status: acctStatus, account } = useAccount();
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "missing">("loading");
  const [openId, setOpenId] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState("loading");
    try {
      const res = await fetch(`/api/attempts/${attemptId}/results`, { cache: "no-store" });
      if (res.status === 404) return setState("missing");
      // Still in progress: this isn't a result yet, send the student back to the test.
      if (res.status === 409) return router.replace(`/attempts/${attemptId}`);
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as ResultsPayload);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [attemptId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const jumpToQuestion = (position: number) => {
    const item = data?.review[position];
    if (!item) return;
    setOpenId(item.questionId);
    // Wait a frame so the accordion has opened before scrolling to it.
    requestAnimationFrame(() => document.getElementById(`rev-${item.questionId}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  if (state === "loading") {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-8 md:px-6" aria-busy="true">
        <p className="sr-only" role="status"><T k="res.loading" /></p>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-56 w-full" />
      </main>
    );
  }

  if (state === "missing" || state === "error" || !data) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        {state === "missing" ? (
          <Card as="div" className="space-y-4">
            <h1 className="text-xl font-semibold text-primary"><T k="t.notFound" /></h1>
            <p className="text-secondary"><T k="t.notFoundBody" /></p>
            <ButtonLink variant="secondary" href="/"><Bi text={{ en: "Dashboard", hi: "डैशबोर्ड" }} inline /></ButtonLink>
          </Card>
        ) : (
          <ErrorState title={<T k="error.title" />} body={<T k="error.body" />} retryLabel={<T k="error.retry" />} onRetry={() => void load()} />
        )}
      </main>
    );
  }

  const { result, attempt, review } = data;
  const tot = result.totals;
  const hasMarks = tot.maxMarks > 0;
  const scorePct = hasMarks ? Math.max(0, tot.marks) / tot.maxMarks : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 md:space-y-6 md:px-6 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ButtonLink variant="ghost" href="/">← <T k="b.back" inline /></ButtonLink>
        <LanguageToggle />
      </div>

      <main id="main" className="space-y-4 md:space-y-6">
        <Card labelledBy="score-title" className="space-y-5">
          <div className="flex flex-wrap items-center gap-5">
            <ProgressRing value={Math.round(scorePct * 100)} max={100} size={128} stroke={10} label={str("res.score.ringAria", { marks: tot.marks, max: tot.maxMarks })} colorClass={scorePct >= 0.75 ? "stroke-correct" : "stroke-brand"}>
              <span className="text-xl font-semibold text-primary">{hasMarks ? `${Math.round(scorePct * 100)}%` : "—"}</span>
            </ProgressRing>
            <div className="min-w-0">
              <p className="text-xs text-secondary"><Bi text={attempt.patternLabel ?? { en: attempt.pattern, hi: attempt.pattern }} inline /></p>
              <h1 id="score-title" className="text-3xl font-semibold tabular-nums text-primary">
                {tot.marks}<span className="text-xl text-secondary"> / {tot.maxMarks}</span>
              </h1>
              <p className="mt-1 text-sm text-secondary"><T k="res.score.marks" /></p>
            </div>
            <ul className="ml-auto grid grid-cols-3 gap-3 text-center text-sm tabular-nums">
              <li className="rounded-xl bg-surface-raised px-4 py-2"><span className="block text-xl font-semibold text-correct">{tot.correct}</span><T k="res.outcome.correct" /></li>
              <li className="rounded-xl bg-surface-raised px-4 py-2"><span className="block text-xl font-semibold text-incorrect">{tot.incorrect + tot.partial}</span><T k="res.outcome.incorrect" /></li>
              <li className="rounded-xl bg-surface-raised px-4 py-2"><span className="block text-xl font-semibold text-skipped">{tot.skipped}</span><T k="res.outcome.skipped" /></li>
            </ul>
          </div>
          {tot.pending > 0 ? <p className="rounded-xl bg-surface-raised p-3 text-sm text-secondary"><T k="res.score.pending" v={{ count: tot.pending }} /></p> : null}
          {tot.estimatedMax ? <p className="rounded-xl bg-surface-raised p-3 text-sm text-secondary tabular-nums"><T k="res.score.estimated" v={{ marks: tot.estimatedMarks ?? 0, max: tot.estimatedMax }} /></p> : null}
          <p className="text-xs text-muted"><T k="res.score.markingNote" /></p>
          {acctStatus === "ready" && !account ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-raised p-3">
              <p className="min-w-0 flex-1 text-sm text-secondary"><T k="auth.saveProgress" /></p>
              <ButtonLink variant="secondary" href={`/signin?mode=signup&next=${encodeURIComponent(`/attempts/${attemptId}/results`)}`}><T k="auth.guestNudge.cta" inline /></ButtonLink>
            </div>
          ) : null}
        </Card>

        <Breakdown result={result} onJumpToQuestion={jumpToQuestion} />
        <InsightsPanel attemptId={attemptId} hasData={tot.attempted > 0} />
        <ReviewList attemptId={attemptId} items={review} openId={openId} onOpenChange={setOpenId} onChanged={() => void load(true)} />
      </main>
    </div>
  );
}
