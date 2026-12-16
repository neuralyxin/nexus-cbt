"use client";

import { useState, type ReactNode } from "react";
import { Bi, T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckIcon } from "@/components/ui/icons";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { ClassLevel, ExamTarget, LangMode, Profile, Stream } from "@/lib/types";
import { LanguageToggle } from "./language-toggle";

const TARGET_OPTIONS: ExamTarget[] = ["UP_BOARD", "JEE_MAIN", "JEE_ADV", "NEET"];

function Choice({ type, name, value, checked, onChange, children }: { type: "radio" | "checkbox"; name: string; value: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label
      className={cn(
        "group relative flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-surface-raised p-4 transition-colors duration-150 ease-out",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
        checked ? "border-brand" : "border-border hover:bg-surface-hover",
      )}
    >
      <input type={type} name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      <span
        aria-hidden="true"
        className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center border-2", type === "radio" ? "rounded-full" : "rounded-md", checked ? "border-brand bg-brand text-bg" : "border-border-strong")}
      >
        {checked ? <CheckIcon size={14} strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

export function Onboarding({ initial, onDone }: { initial: Profile | null; onDone: (p: Profile) => void }) {
  const { mode, setMode, t } = useLang();
  const [stream, setStream] = useState<Stream>(initial?.stream ?? "PCM");
  const [classLevel, setClassLevel] = useState<ClassLevel>(initial?.classLevel ?? 12);
  const [targets, setTargets] = useState<ExamTarget[]>(initial?.targets ?? []);
  const [error, setError] = useState(false);

  const toggleTarget = (x: ExamTarget) => {
    setError(false);
    setTargets((prev) => (prev.includes(x) ? prev.filter((p) => p !== x) : [...prev, x]));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (targets.length === 0) {
      setError(true);
      return;
    }
    onDone({ stream, classLevel, targets });
  };

  const legend = "mb-3 text-base font-semibold text-primary";

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 md:px-6 md:py-12">
      <Card as="div" className="space-y-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-primary">
              <T k="onboard.title" />
            </h1>
            <p className="mt-2 text-secondary">
              <T k="onboard.subtitle" />
            </p>
          </div>
          <LanguageToggle />
        </div>

        <form onSubmit={submit} className="space-y-8" noValidate>
          <fieldset>
            <legend className={legend}>
              <T k="onboard.stream" />
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["PCM", "PCB"] as const).map((s) => (
                <Choice key={s} type="radio" name="stream" value={s} checked={stream === s} onChange={() => setStream(s)}>
                  <span className="block font-medium text-primary">{s}</span>
                  <span className="mt-0.5 block text-sm text-secondary">
                    <Bi text={t(`stream.${s}`)} />
                  </span>
                </Choice>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className={legend}>
              <T k="onboard.class" />
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {([11, 12] as const).map((c) => (
                <Choice key={c} type="radio" name="class" value={String(c)} checked={classLevel === c} onChange={() => setClassLevel(c)}>
                  <span className="font-medium text-primary">
                    <T k="top.class" v={{ n: c }} />
                  </span>
                </Choice>
              ))}
            </div>
          </fieldset>

          <fieldset aria-describedby={error ? "targets-error" : undefined}>
            <legend className={legend}>
              <T k="onboard.targets" />
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {TARGET_OPTIONS.map((x) => (
                <Choice key={x} type="checkbox" name="targets" value={x} checked={targets.includes(x)} onChange={() => toggleTarget(x)}>
                  <span className="font-medium text-primary">
                    <Bi text={t(`pattern.${x}`)} inline />
                  </span>
                </Choice>
              ))}
            </div>
            {error ? (
              <p id="targets-error" role="alert" className="mt-2 text-sm text-incorrect">
                <T k="onboard.targetsError" />
              </p>
            ) : null}
          </fieldset>

          <fieldset>
            <legend className={legend}>
              <T k="onboard.language" />
            </legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ["en", "English"],
                  ["hi", "हिन्दी"],
                  ["both", "English + हिन्दी"],
                ] as Array<[LangMode, string]>
              ).map(([value, label]) => (
                <Choice key={value} type="radio" name="language" value={value} checked={mode === value} onChange={() => setMode(value)}>
                  <span className="font-medium text-primary" lang={value === "hi" ? "hi" : undefined}>
                    {label}
                  </span>
                </Choice>
              ))}
            </div>
          </fieldset>

          <Button type="submit" variant="primary" size="lg" className="w-full sm:w-auto">
            <T k="onboard.submit" />
          </Button>
        </form>
      </Card>
    </main>
  );
}
