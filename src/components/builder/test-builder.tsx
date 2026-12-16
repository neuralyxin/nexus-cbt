"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bi, T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/states";
import { useSyllabusVersion } from "@/components/syllabus-provider";
import { EXAM_PATTERNS, suggestedDurationSec } from "@/data/exam-patterns";
import { chaptersFor, getChapter, type ExamTag } from "@/data/syllabus";
import { LanguageToggle } from "@/components/dashboard/language-toggle";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import { QUESTION_TYPES, type QuestionType } from "@/lib/question-schema";
import { MAX_QUESTIONS, type TestConfig } from "@/lib/test-config";
import type { ClassLevel, ExamTarget, LangMode, Stream, SubjectId } from "@/lib/types";
import { useProfile } from "@/lib/use-profile";
import { ChapterTree, type Selection } from "./chapter-tree";
import { Generating } from "./generating";

type Source = TestConfig["source"];
type Difficulty = TestConfig["difficulty"];

interface Draft {
  stream: Stream;
  classes: ClassLevel[];
  subject: SubjectId | null;
  selection: Selection;
  pattern: ExamTarget;
  types: QuestionType[] | "mixed";
  source: Source;
  difficulty: Difficulty;
  count: number;
  timerOn: boolean;
  /** Minutes; null means "use the suggestion for this pattern and count". */
  durationMin: number | null;
}

const STEPS = ["stream", "class", "subject", "chapters", "pattern", "type", "source", "difficulty", "count", "language"] as const;
type Step = (typeof STEPS)[number];

const SUBJECTS_FOR: Record<Stream, SubjectId[]> = { PCM: ["physics", "chemistry", "maths"], PCB: ["physics", "chemistry", "biology"] };

function patternDefaults(p: ExamTarget): Pick<Draft, "types" | "count"> {
  const pat = EXAM_PATTERNS[p];
  return { types: pat.defaultType === "mixed" ? "mixed" : [pat.defaultType], count: pat.defaultCount };
}

function resolvedTypes(d: Draft): QuestionType[] {
  return d.types === "mixed" ? EXAM_PATTERNS[d.pattern].questionTypes : d.types;
}

function toConfig(d: Draft, language: LangMode): TestConfig | null {
  if (!d.subject) return null;
  const types = resolvedTypes(d);
  const minutes = d.durationMin ?? Math.round(suggestedDurationSec(EXAM_PATTERNS[d.pattern], types, d.count) / 60);
  return {
    stream: d.stream,
    classes: d.classes,
    subject: d.subject,
    selection: Object.entries(d.selection).map(([chapterId, v]) => (v === "all" ? { chapterId } : { chapterId, topicIds: v })),
    pattern: d.pattern,
    types,
    source: d.source,
    difficulty: d.difficulty,
    count: d.count,
    timer: d.timerOn ? { enabled: true, durationSec: minutes * 60 } : { enabled: false },
    language,
  };
}

/** Why a pattern can't be used with the chosen chapters, or null when it can. */
function patternBlocker(d: Draft, p: ExamTarget): string | null {
  const tag: ExamTag = EXAM_PATTERNS[p].tag;
  for (const id of Object.keys(d.selection)) {
    const ch = getChapter(id);
    if (ch && !ch.tags.includes(tag)) return `${ch.subject}`;
  }
  return null;
}

function Choice({ name, checked, onChange, disabled, children, hint }: { name: string; checked: boolean; onChange: () => void; disabled?: boolean; children: ReactNode; hint?: ReactNode }) {
  return (
    <label
      className={cn(
        "relative flex min-h-11 items-start gap-3 rounded-xl border bg-surface-raised p-4 transition-colors duration-150 ease-out",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
        checked ? "border-brand" : "border-border",
        !checked && !disabled && "hover:bg-surface-hover",
      )}
    >
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} className="sr-only" />
      <span aria-hidden="true" className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2", checked ? "border-brand bg-brand text-bg" : "border-border-strong")}>
        {checked ? <CheckIcon size={14} strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-primary">{children}</span>
        {hint ? <span className="mt-0.5 block text-sm text-secondary">{hint}</span> : null}
      </span>
    </label>
  );
}

export function TestBuilder() {
  // The chapter list below is memoised, so it must depend on the syllabus version or an admin's edit never shows up.
  const syllabusVersion = useSyllabusVersion();
  const { profile, hydrated } = useProfile();
  const { mode, setMode, str, t } = useLang();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [building, setBuilding] = useState<TestConfig | null>(null);
  const [pyqCount, setPyqCount] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  // Build the starting draft from the profile and any ?subject=&chapter=&topic=&count= from dashboard links.
  useEffect(() => {
    if (!hydrated || draft) return;
    const q = new URLSearchParams(window.location.search);
    const stream: Stream = profile?.stream ?? "PCM";
    const pattern: ExamTarget = profile?.targets[0] ?? "NEET";
    const subjectParam = q.get("subject") as SubjectId | null;
    const subject = subjectParam && SUBJECTS_FOR[stream].includes(subjectParam) ? subjectParam : null;
    const classLevel: ClassLevel = profile?.classLevel ?? 12;

    const selection: Selection = {};
    const chapterParam = q.get("chapter");
    const chapter = chapterParam ? getChapter(chapterParam) : undefined;
    if (chapter && subject && chapter.subject === subject) {
      const topic = q.get("topic");
      selection[chapter.id] = topic && chapter.topics.some((x) => x.id === topic) ? [topic] : "all";
    }
    const defaults = patternDefaults(pattern);
    const countParam = Number(q.get("count"));
    setDraft({
      stream,
      classes: chapter && chapter.classLevel !== classLevel ? [chapter.classLevel] : [classLevel],
      subject,
      selection,
      pattern,
      ...defaults,
      count: Number.isInteger(countParam) && countParam >= 1 && countParam <= MAX_QUESTIONS ? countParam : defaults.count,
      source: "ai",
      difficulty: "adaptive",
      timerOn: true,
      durationMin: null,
    });
    // Arriving with a subject skips the questions the dashboard already answered.
    setStepIdx(subject ? (Object.keys(selection).length > 0 ? STEPS.indexOf("pattern") : STEPS.indexOf("chapters")) : 0);
  }, [hydrated, profile, draft]);

  useEffect(() => {
    heading.current?.focus();
  }, [stepIdx]);

  // How many approved past-year questions exist for this subject (0 until an admin imports and approves some).
  const subjectForBank = draft?.subject ?? null;
  const patternForBank = draft?.pattern ?? null;
  useEffect(() => {
    if (!subjectForBank || !patternForBank) return;
    let alive = true;
    setPyqCount(0);
    fetch(`/api/bank/availability?subject=${subjectForBank}&pattern=${patternForBank}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { pyq: 0 }))
      .then((d: { pyq?: number }) => alive && setPyqCount(d.pyq ?? 0))
      .catch(() => alive && setPyqCount(0));
    return () => {
      alive = false;
    };
  }, [subjectForBank, patternForBank]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- syllabusVersion is the cache key for the module-level syllabus
  const chapters = useMemo(() => (draft?.subject ? chaptersFor(draft.subject, draft.classes) : []), [draft?.subject, draft?.classes, syllabusVersion]);

  if (!draft) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <Skeleton className="h-96 w-full" />
      </main>
    );
  }

  if (building) return <Generating config={building} onBack={() => setBuilding(null)} />;

  const step: Step = STEPS[stepIdx] ?? "stream";
  const update = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const pat = EXAM_PATTERNS[draft.pattern];
  const types = resolvedTypes(draft);
  const suggestedMin = Math.round(suggestedDurationSec(pat, types, draft.count) / 60);
  const minutes = draft.durationMin ?? suggestedMin;

  const valid: Record<Step, boolean> = {
    stream: true,
    class: draft.classes.length > 0,
    subject: draft.subject !== null,
    chapters: Object.keys(draft.selection).length > 0,
    pattern: patternBlocker(draft, draft.pattern) === null,
    type: types.length > 0,
    source: draft.source === "ai" || (!types.includes("written") && (draft.source === "mix" || pyqCount > 0)),
    difficulty: true,
    count: draft.count >= 1 && (!draft.timerOn || (minutes >= 1 && minutes <= 240)),
    language: true,
  };

  const setStream = (stream: Stream) => update({ stream, subject: draft.subject && SUBJECTS_FOR[stream].includes(draft.subject) ? draft.subject : null, selection: draft.subject && SUBJECTS_FOR[stream].includes(draft.subject) ? draft.selection : {} });
  const setClasses = (classes: ClassLevel[]) => {
    // Drop chapters that fall outside the new class choice.
    const keep = Object.fromEntries(Object.entries(draft.selection).filter(([id]) => classes.includes((getChapter(id)?.classLevel ?? 12) as ClassLevel)));
    update({ classes, selection: keep });
  };
  const setPattern = (pattern: ExamTarget) => update({ pattern, source: "ai", ...patternDefaults(pattern), durationMin: null });
  const goNext = () => valid[step] && setStepIdx((i) => Math.min(STEPS.length - 1, i + 1));
  const goBack = () => setStepIdx((i) => Math.max(0, i - 1));
  const allValid = STEPS.every((s) => valid[s]) && draft.subject !== null;

  const build = () => {
    const cfg = toConfig(draft, mode);
    if (cfg && allValid) setBuilding(cfg);
  };

  const classChoices: Array<{ id: string; classes: ClassLevel[]; label: ReactNode }> = [
    { id: "11", classes: [11], label: <T k="top.class" v={{ n: 11 }} /> },
    { id: "12", classes: [12], label: <T k="top.class" v={{ n: 12 }} /> },
    { id: "both", classes: [11, 12], label: <T k="b.bothClasses" /> },
  ];

  const summaryRows: Array<{ step: Step; label: string; value: ReactNode }> = [
    { step: "stream", label: "b.step.stream", value: draft.stream },
    { step: "class", label: "b.step.class", value: draft.classes.join(" + ") },
    { step: "subject", label: "b.step.subject", value: draft.subject ? <Bi text={t(`subject.${draft.subject}`)} inline /> : <T k="b.notSet" /> },
    { step: "chapters", label: "b.step.chapters", value: <span className="tabular-nums"><T k="b.chaptersSelected" v={{ count: Object.keys(draft.selection).length }} /></span> },
    { step: "pattern", label: "b.step.pattern", value: <Bi text={pat.label} inline /> },
    { step: "type", label: "b.step.type", value: draft.types === "mixed" ? <T k="b.type.mixed" inline /> : <T k={`b.type.${types[0] ?? "mcq_single"}`} inline /> },
    { step: "source", label: "b.step.source", value: <T k={`b.source.${draft.source}`} inline /> },
    { step: "difficulty", label: "b.step.difficulty", value: <T k={`b.diff.${draft.difficulty}`} inline /> },
    { step: "count", label: "b.step.count", value: <span className="tabular-nums">{str("tests.questions", { count: draft.count })} · {draft.timerOn ? str("tests.duration", { min: minutes }) : str("b.untimed")}</span> },
    { step: "language", label: "b.step.language", value: mode === "both" ? "EN + हिं" : mode === "en" ? "EN" : "हिं" },
  ];

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm text-secondary hover:bg-surface-raised hover:text-primary">
          ← <T k="b.back" />
        </Link>
        <LanguageToggle />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card as="div" className="space-y-6">
          <div>
            <p className="text-xs text-secondary tabular-nums" aria-live="polite">
              <T k="b.stepOf" v={{ n: stepIdx + 1, total: STEPS.length }} />
            </p>
            <div role="progressbar" aria-label={str("b.stepOf", { n: stepIdx + 1, total: STEPS.length })} aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={stepIdx + 1} className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-raised">
              <div className="h-full rounded-full bg-brand transition-[width] duration-200 ease-out" style={{ width: `${((stepIdx + 1) / STEPS.length) * 100}%` }} />
            </div>
            <h1 ref={heading} tabIndex={-1} className="mt-4 text-3xl font-semibold text-primary outline-none">
              <T k={`b.step.${step}`} />
            </h1>
            <p className="mt-1 text-secondary">
              <T k={`b.help.${step}`} />
            </p>
          </div>

          {step === "stream" ? (
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only"><T k="b.step.stream" /></legend>
              {(["PCM", "PCB"] as const).map((s) => (
                <Choice key={s} name="stream" checked={draft.stream === s} onChange={() => setStream(s)} hint={<Bi text={t(`stream.${s}`)} />}>
                  {s}
                </Choice>
              ))}
            </fieldset>
          ) : null}

          {step === "class" ? (
            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="sr-only"><T k="b.step.class" /></legend>
              {classChoices.map((c) => (
                <Choice key={c.id} name="class" checked={draft.classes.join() === c.classes.join()} onChange={() => setClasses(c.classes)}>
                  {c.label}
                </Choice>
              ))}
            </fieldset>
          ) : null}

          {step === "subject" ? (
            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="sr-only"><T k="b.step.subject" /></legend>
              {SUBJECTS_FOR[draft.stream].map((s) => (
                <Choice key={s} name="subject" checked={draft.subject === s} onChange={() => update({ subject: s, selection: s === draft.subject ? draft.selection : {} })}>
                  <Bi text={t(`subject.${s}`)} />
                </Choice>
              ))}
            </fieldset>
          ) : null}

          {step === "chapters" ? <ChapterTree chapters={chapters} selection={draft.selection} onChange={(selection) => update({ selection })} /> : null}

          {step === "pattern" ? (
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only"><T k="b.step.pattern" /></legend>
              {(Object.keys(EXAM_PATTERNS) as ExamTarget[]).map((p) => {
                const blocked = patternBlocker(draft, p);
                return (
                  <Choice key={p} name="pattern" checked={draft.pattern === p} disabled={blocked !== null} onChange={() => setPattern(p)} hint={blocked ? <T k="b.pattern.blocked" v={{ subject: t(`subject.${blocked}`) }} /> : <T k={`b.pattern.${p}`} />}>
                    <Bi text={EXAM_PATTERNS[p].label} inline />
                  </Choice>
                );
              })}
            </fieldset>
          ) : null}

          {step === "type" ? (
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only"><T k="b.step.type" /></legend>
              <Choice name="type" checked={draft.types === "mixed"} onChange={() => update({ types: "mixed", source: pat.questionTypes.includes("written") ? "ai" : draft.source })} hint={<T k="b.type.mixedHint" />}>
                <T k="b.type.mixed" />
              </Choice>
              {QUESTION_TYPES.filter((qt) => pat.questionTypes.includes(qt)).map((qt) => (
                <Choice key={qt} name="type" checked={Array.isArray(draft.types) && draft.types[0] === qt} onChange={() => update({ types: [qt], source: qt === "written" ? "ai" : draft.source })}>
                  <T k={`b.type.${qt}`} />
                </Choice>
              ))}
            </fieldset>
          ) : null}

          {step === "source" ? (
            <fieldset className="grid gap-3">
              <legend className="sr-only"><T k="b.step.source" /></legend>
              <Choice name="source" checked={draft.source === "ai"} onChange={() => update({ source: "ai" })} hint={<T k="b.source.aiHint" />}>
                <T k="b.source.ai" />
              </Choice>
              <Choice name="source" checked={draft.source === "pyq"} disabled={pyqCount === 0 || types.includes("written")} onChange={() => update({ source: "pyq" })} hint={pyqCount > 0 && !types.includes("written") ? <T k="b.source.pyqAvail" v={{ count: pyqCount }} /> : <T k="b.source.pyqHint" />}>
                <T k="b.source.pyq" />
              </Choice>
              <Choice name="source" checked={draft.source === "mix"} disabled={types.includes("written")} onChange={() => update({ source: "mix" })} hint={<T k="b.source.mixHint" />}>
                <T k="b.source.mix" />
              </Choice>
            </fieldset>
          ) : null}

          {step === "difficulty" ? (
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only"><T k="b.step.difficulty" /></legend>
              {(["easy", "medium", "hard", "adaptive"] as const).map((d) => (
                <Choice key={d} name="difficulty" checked={draft.difficulty === d} onChange={() => update({ difficulty: d })} hint={<T k={`b.diff.${d}Hint`} />}>
                  <T k={`b.diff.${d}`} />
                </Choice>
              ))}
            </fieldset>
          ) : null}

          {step === "count" ? (
            <div className="space-y-6">
              <div>
                <label htmlFor="count" className="mb-2 flex items-baseline justify-between text-sm text-secondary">
                  <T k="b.count.label" />
                  <output htmlFor="count" className="text-xl font-semibold tabular-nums text-primary">{draft.count}</output>
                </label>
                <input id="count" type="range" min={1} max={MAX_QUESTIONS} value={draft.count} onChange={(e) => update({ count: Number(e.target.value), durationMin: null })} className="h-11 w-full accent-[var(--brand)]" />
                <div className="mt-2 flex flex-wrap gap-2">
                  {pat.presets.map((n) => (
                    <Button key={n} variant={draft.count === n ? "primary" : "secondary"} aria-pressed={draft.count === n} onClick={() => update({ count: n, durationMin: null })} className="tabular-nums">
                      {n}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface-raised p-4">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand">
                  <input type="checkbox" checked={draft.timerOn} onChange={(e) => update({ timerOn: e.target.checked })} className="size-5 accent-[var(--brand)]" />
                  <span>
                    <span className="block font-medium text-primary"><T k="b.timer.on" /></span>
                    <span className="block text-sm text-secondary"><T k="b.timer.hint" /></span>
                  </span>
                </label>
                {draft.timerOn ? (
                  <div className="mt-3">
                    <label htmlFor="minutes" className="mb-1 block text-xs text-secondary">
                      <T k="b.timer.minutes" />
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="minutes"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={240}
                        value={minutes}
                        onChange={(e) => update({ durationMin: e.target.value === "" ? 0 : Number(e.target.value) })}
                        aria-invalid={minutes < 1 || minutes > 240}
                        className="min-h-11 w-28 rounded-xl border border-border-strong bg-surface px-3 text-base tabular-nums text-primary"
                      />
                      <span className="text-sm text-secondary tabular-nums"><T k="b.timer.suggested" v={{ min: suggestedMin }} /></span>
                    </div>
                    {minutes < 1 || minutes > 240 ? <p role="alert" className="mt-1 text-sm text-incorrect"><T k="b.timer.range" /></p> : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {step === "language" ? (
            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="sr-only"><T k="b.step.language" /></legend>
              {([["en", "English"], ["hi", "हिन्दी"], ["both", "English + हिन्दी"]] as Array<[LangMode, string]>).map(([v, label]) => (
                <Choice key={v} name="language" checked={mode === v} onChange={() => setMode(v)}>
                  <span lang={v === "hi" ? "hi" : undefined}>{label}</span>
                </Choice>
              ))}
            </fieldset>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Button variant="secondary" onClick={goBack} disabled={stepIdx === 0}>
              <T k="b.prev" />
            </Button>
            {stepIdx < STEPS.length - 1 ? (
              <Button variant="primary" onClick={goNext} disabled={!valid[step]}>
                <T k="b.next" />
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={build} disabled={!allValid}>
                <T k="b.build" />
              </Button>
            )}
          </div>
          {!valid[step] ? (
            <p role="alert" className="-mt-2 text-sm text-incorrect">
              <T k={`b.need.${step}`} />
            </p>
          ) : null}
        </Card>

        <aside aria-label={str("b.summary")} className="lg:sticky lg:top-6 lg:self-start">
          <Card as="div" className="space-y-3">
            <h2 className="text-xl font-semibold text-primary"><T k="b.summary" /></h2>
            <dl className="space-y-1">
              {summaryRows.map((r) => (
                <div key={r.step} className="flex items-center justify-between gap-3 text-sm">
                  <dt className="text-secondary"><T k={r.label} inline /></dt>
                  <dd className="min-w-0 text-right">
                    <button type="button" onClick={() => setStepIdx(STEPS.indexOf(r.step))} className={cn("min-h-11 min-w-11 rounded-lg px-2 text-right hover:bg-surface-raised", r.step === step ? "text-primary" : "text-secondary")} aria-label={`${str("b.change")}: ${str(r.label)}`}>
                      {r.value}
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
            <Button variant="primary" onClick={build} disabled={!allValid} className="w-full">
              <T k="b.build" />
            </Button>
            {!allValid ? <p className="text-xs text-muted"><T k="b.finishSteps" /></p> : null}
          </Card>
        </aside>
      </div>
    </main>
  );
}
