"use client";

import { useState } from "react";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { RichBi } from "@/components/math/rich-text";
import { Bi, T } from "@/components/ui/bi";
import { SubjectChip } from "@/components/ui/chip";
import { CheckIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { useLang } from "@/lib/i18n/use-lang";
import type { AnswerRecord, ResponseValue } from "@/lib/offline/attempt-types";
import type { PublicQuestion } from "@/lib/question-schema";
import type { LangMode } from "@/lib/types";
import { WrittenInput } from "./written-input";

const NUMBER_RE = /^-?\d*\.?\d*(e[+-]?\d*)?$/i;

interface Props {
  attemptId: string;
  question: PublicQuestion;
  index: number;
  total: number;
  record: AnswerRecord | undefined;
  onResponse: (r: ResponseValue | null) => void;
}

export function QuestionView({ attemptId, question: q, index, total, record, onResponse }: Props) {
  const { t, str } = useLang();
  // Per-question override; null follows the global toggle. Resets when the student moves on.
  const [override, setOverride] = useState<{ id: string; mode: LangMode } | null>(null);
  const mode = override?.id === q.id ? override.mode : undefined;
  const response = record?.response ?? null;
  const picked = response?.kind === "options" ? response.ids : [];
  const multi = q.type === "mcq_multi";

  const choose = (id: string) => {
    if (multi) onResponse({ kind: "options", ids: picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id].sort() });
    else onResponse({ kind: "options", ids: [id] });
  };

  return (
    <article aria-labelledby="q-heading" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="q-heading" className="text-xl font-semibold tabular-nums text-primary">
            <T k="t.questionOf" v={{ n: index + 1, total }} />
          </h2>
          <SubjectChip subject={q.subject}>
            <Bi text={t(`subject.${q.subject}`)} inline />
          </SubjectChip>
          <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-secondary">
            <T k={`b.type.${q.type}`} inline />
          </span>
          {/* Set by the server from the imported paper's metadata, never by a model. */}
          {q.pyq ? (
            <span className="rounded-full border border-review px-2.5 py-0.5 text-xs text-review">
              <T k="pyq.badge" v={{ exam: t(`pattern.${q.pyq.exam}`), year: q.pyq.year }} inline />
            </span>
          ) : null}
        </div>
        <ToggleGroup.Root
          type="single"
          value={mode ?? "global"}
          onValueChange={(v) => v && setOverride(v === "global" ? null : { id: q.id, mode: v as LangMode })}
          aria-label={str("t.langThisQuestion")}
          className="inline-flex rounded-xl border border-border bg-surface-raised p-0.5"
        >
          {(
            [
              ["global", "Auto"],
              ["en", "EN"],
              ["hi", "हिं"],
              ["both", "Both"],
            ] as const
          ).map(([v, label]) => (
            <ToggleGroup.Item key={v} value={v} lang={v === "hi" ? "hi" : undefined} className="min-h-11 min-w-11 rounded-[10px] px-2.5 text-xs font-medium text-secondary hover:text-primary data-[state=on]:bg-surface data-[state=on]:text-primary data-[state=on]:shadow-[inset_0_0_0_1px_var(--border-strong)]">
              {label}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </header>

      {q.maxMarks ? (
        <p className="text-xs text-secondary tabular-nums">
          <T k="t.marks" v={{ n: q.maxMarks }} />
        </p>
      ) : null}

      <div className="text-base leading-relaxed text-primary">
        <RichBi text={q.question} mode={mode} />
      </div>

      {q.options ? (
        <fieldset>
          <legend className="mb-2 text-sm text-secondary">
            <T k={multi ? "t.pickMany" : "t.pickOne"} />
          </legend>
          <ul className="space-y-3">
            {q.options.map((o, i) => {
              const on = picked.includes(o.id);
              return (
                <li key={o.id}>
                  <label
                    className={cn(
                      "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-surface-raised p-4 transition-colors duration-150 ease-out hover:bg-surface-hover",
                      "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
                      on ? "border-brand" : "border-border",
                    )}
                  >
                    <input type={multi ? "checkbox" : "radio"} name={`opt-${q.id}`} checked={on} onChange={() => choose(o.id)} className="sr-only" />
                    <span aria-hidden="true" className={cn("flex size-7 shrink-0 items-center justify-center border-2 text-sm font-semibold", multi ? "rounded-md" : "rounded-full", on ? "border-brand bg-brand text-bg" : "border-border-strong text-secondary")}>
                      {on ? <CheckIcon size={16} strokeWidth={3} /> : o.id}
                    </span>
                    <span className="min-w-0 flex-1 pt-0.5 text-base text-primary">
                      <span className="sr-only">{o.id}. </span>
                      <RichBi text={o} mode={mode} />
                    </span>
                    <kbd aria-hidden="true" className="hidden rounded border border-border px-1.5 text-xs text-muted sm:block">{i + 1}</kbd>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : null}

      {q.type === "numerical" ? (
        <div>
          <label htmlFor="num-answer" className="mb-1 block text-sm text-secondary">
            <T k="t.numAnswer" />
          </label>
          <input
            id="num-answer"
            inputMode="decimal"
            autoComplete="off"
            value={response?.kind === "number" ? response.value : ""}
            onChange={(e) => {
              const v = e.target.value.replace(/\s/g, "");
              if (!NUMBER_RE.test(v)) return;
              onResponse(v === "" ? null : { kind: "number", value: v });
            }}
            className="min-h-12 w-full max-w-xs rounded-xl border border-border-strong bg-surface-raised px-4 text-xl tabular-nums text-primary"
          />
          <p className="mt-1 text-xs text-muted">
            <T k="t.numHint" />
          </p>
        </div>
      ) : null}

      {q.type === "written" ? (
        <WrittenInput attemptId={attemptId} questionId={q.id} value={response?.kind === "written" ? response : null} onChange={(r) => onResponse(r.text === "" && r.photoIds.length === 0 ? null : r)} />
      ) : null}
    </article>
  );
}
