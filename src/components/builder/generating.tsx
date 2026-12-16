"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RichBi } from "@/components/math/rich-text";
import { Bi, T } from "@/components/ui/bi";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { useLang } from "@/lib/i18n/use-lang";
import type { PublicQuestion } from "@/lib/question-schema";
import type { GenerateEvent, TestConfig } from "@/lib/test-config";

type Status = "working" | "done" | "failed";

export function Generating({ config, onBack }: { config: TestConfig; onBack: () => void }) {
  const router = useRouter();
  const { str } = useLang();
  const [status, setStatus] = useState<Status>("working");
  const [ready, setReady] = useState(0);
  const [total, setTotal] = useState(config.count);
  const [stage, setStage] = useState<"bank" | "generating" | "verifying">("bank");
  const [first, setFirst] = useState<PublicQuestion | null>(null);
  const [notices, setNotices] = useState<Array<"regenerated" | "short" | "pyq_empty">>([]);
  const [error, setError] = useState<{ code: string; message: string; retryAfterSec?: number } | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const started = useRef(-1);

  useEffect(() => {
    // Strict mode mounts effects twice in dev. Start one request per run and never abort it on cleanup:
    // if the student leaves, the server still finishes the test and it can be resumed from the dashboard.
    if (started.current === run) return;
    started.current = run;
    setStatus("working");
    setError(null);
    setNotices([]);
    setFirst(null);
    setReady(0);

    (async () => {
      try {
        const res = await fetch("/api/tests/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(config) });
        if (!res.body) throw new Error("no stream");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finalReady = 0;
        let sawError = false;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let nl = buffer.indexOf("\n");
          while (nl >= 0) {
            const raw = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            nl = buffer.indexOf("\n");
            if (!raw) continue;
            const e = JSON.parse(raw) as GenerateEvent;
            if (e.type === "start") {
              setAttemptId(e.attemptId);
              setTotal(e.total);
            } else if (e.type === "progress") {
              setStage(e.stage);
              setReady(e.ready);
            } else if (e.type === "question") {
              setReady(e.position + 1);
              if (e.position === 0) setFirst(e.question);
            } else if (e.type === "notice") {
              setNotices((n) => (n.includes(e.code) ? n : [...n, e.code]));
            } else if (e.type === "error") {
              sawError = true;
              setError({ code: e.code, message: e.message, retryAfterSec: e.retryAfterSec });
            } else if (e.type === "complete") {
              finalReady = e.ready;
              setAttemptId(e.attemptId);
              setTotal(e.total);
              setReady(e.ready);
            }
          }
        }
        if (finalReady > 0) setStatus("done");
        else {
          if (!sawError) setError({ code: "empty", message: "" });
          setStatus("failed");
        }
      } catch (err) {
        setError({ code: "network", message: "" });
        setStatus("failed");
      }
    })();
    // `config` is fixed for the lifetime of this screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const startTest = () => attemptId && router.push(`/attempts/${attemptId}`);
  const pct = total > 0 ? Math.round((ready / total) * 100) : 0;

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 md:px-6 md:py-12">
      <Card as="div" className="space-y-6">
        <div className="flex items-center gap-5">
          <ProgressRing value={ready} max={total} size={96} label={str("gen.ringAria", { ready, total })}>
            <span className="text-xl font-semibold text-primary">{pct}%</span>
          </ProgressRing>
          <div>
            <h1 className="text-xl font-semibold text-primary">
              <T k={status === "done" ? "gen.doneTitle" : status === "failed" ? "gen.failedTitle" : "gen.title"} />
            </h1>
            <p role="status" className="mt-1 text-sm text-secondary tabular-nums">
              {status === "working" ? <T k={`gen.stage.${stage}`} v={{ ready, total }} /> : status === "done" ? <T k="gen.readyCount" v={{ ready, total }} /> : null}
            </p>
          </div>
        </div>

        {first ? (
          <div className="rounded-xl border border-border bg-surface-raised p-4">
            <p className="mb-2 text-xs text-secondary">
              <T k="gen.preview" />
            </p>
            <div className="text-base text-primary">
              <RichBi text={first.question} />
            </div>
          </div>
        ) : null}

        {notices.map((code) => (
          <p key={code} className="rounded-xl bg-surface-raised p-3 text-sm text-secondary tabular-nums">
            <T k={`gen.notice.${code}`} v={{ ready, total: config.count }} />
          </p>
        ))}

        {error ? (
          <div role="alert" className="rounded-xl border border-border-strong bg-surface-raised p-4 text-sm">
            <p className="font-medium text-primary">
              <T k={error.code === "rate_limited" ? "gen.err.rate" : error.code.startsWith("cost_cap") ? "gen.err.cost" : error.code === "network" ? "gen.err.network" : error.code === "invalid" ? "gen.err.invalid" : "gen.err.generic"} />
            </p>
            {error.code === "invalid" ? <p className="mt-1 text-secondary">{error.message}</p> : null}
            {error.retryAfterSec ? (
              <p className="mt-1 text-secondary tabular-nums">
                <T k="gen.err.wait" v={{ min: Math.max(1, Math.ceil(error.retryAfterSec / 60)) }} />
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {status === "done" ? (
            <Button variant="primary" size="lg" onClick={startTest}>
              <T k="gen.start" />
            </Button>
          ) : null}
          {status === "failed" && error?.code !== "rate_limited" && !error?.code.startsWith("cost_cap") && error?.code !== "invalid" ? (
            <Button variant="primary" onClick={() => setRun((n) => n + 1)}>
              <T k="error.retry" />
            </Button>
          ) : null}
          {status !== "working" ? (
            <Button variant="secondary" onClick={onBack}>
              <T k="gen.changeSetup" />
            </Button>
          ) : null}
          {status === "failed" && ready > 0 && attemptId ? (
            <Button variant="secondary" onClick={startTest}>
              <T k="gen.startPartial" v={{ ready }} />
            </Button>
          ) : null}
          {status === "working" ? (
            <ButtonLink variant="ghost" href="/">
              <Bi text={{ en: "Back to dashboard", hi: "डैशबोर्ड पर लौटें" }} inline />
            </ButtonLink>
          ) : null}
        </div>
      </Card>
    </main>
  );
}
