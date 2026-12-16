"use client";

import * as Accordion from "@radix-ui/react-accordion";
import { Bi, T } from "@/components/ui/bi";
import { Button, ButtonLink } from "@/components/ui/button";
import { Chip, SubjectChip } from "@/components/ui/chip";
import { BellIcon, CheckIcon, ChevronDownIcon, ClockIcon, DownloadIcon, PlayIcon } from "@/components/ui/icons";
import { downloadIcs } from "@/lib/ics";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { UpcomingTest } from "@/lib/types";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Message key + values for "in 2d 4h" style countdowns; `scope` picks "starts in" vs "closes in" wording. */
export function countdownParts(ms: number, scope: "tests.countdown" | "tests.closesIn"): { key: string; values: Record<string, number> } {
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / HOUR);
  const m = Math.floor((ms % HOUR) / MIN);
  if (d > 0) return { key: `${scope}.dh`, values: { d, h } };
  if (h > 0) return { key: `${scope}.hm`, values: { h, m } };
  return { key: `${scope}.m`, values: { m: Math.max(1, m) } };
}

interface TestRowProps {
  test: UpcomingTest;
  now: number;
  /** The soonest test that hasn't opened yet gets the live countdown. */
  isNext: boolean;
  reminderOn: boolean;
  onToggleReminder: (id: string) => void;
}

export function TestRow({ test, now, isNext, reminderOn, onToggleReminder }: TestRowProps) {
  const { t, str, mode } = useLang();
  const isLive = now >= test.startsAt && now <= test.windowEndsAt;
  const start = new Date(test.startsAt);
  const dateLocale = mode === "hi" ? "hi-IN" : "en-IN";
  const weekday = new Intl.DateTimeFormat(dateLocale, { weekday: "short" }).format(start);
  const month = new Intl.DateTimeFormat(dateLocale, { month: "short" }).format(start);
  const time = new Intl.DateTimeFormat(dateLocale, { hour: "numeric", minute: "2-digit" }).format(start);
  const fullDate = new Intl.DateTimeFormat(dateLocale, { dateStyle: "full", timeStyle: "short" }).format(start);

  const countdown = countdownParts(test.startsAt - now, "tests.countdown");
  const closes = countdownParts(test.windowEndsAt - now, "tests.closesIn");

  return (
    <Accordion.Item value={test.id} className="rounded-xl border border-border bg-surface-raised">
      <Accordion.Header asChild>
        <h3>
          <Accordion.Trigger
            className="group flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors duration-150 ease-out hover:bg-surface-hover"
            aria-label={`${str("tests.toggleDetails")}: ${test.title.en}`}
          >
            <span aria-hidden="true" className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-border-strong bg-surface py-1.5 tabular-nums">
              <span className="text-xs text-secondary">{weekday}</span>
              <span className="text-xl font-semibold leading-tight text-primary">{start.getDate()}</span>
              <span className="text-xs text-secondary">{month}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-primary">
                <Bi text={test.title} />
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-1.5">
                <Chip className="border-border-strong text-primary">
                  <Bi text={t(`pattern.${test.pattern}`)} inline />
                </Chip>
                <Chip className="tabular-nums">
                  <ClockIcon size={14} />
                  <T k="tests.duration" v={{ min: test.durationMin }} inline />
                </Chip>
                <Chip className="tabular-nums">
                  <T k="tests.questions" v={{ count: test.questions }} inline />
                </Chip>
              </span>
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {test.subjects.map((s) => (
                  <SubjectChip key={s} subject={s}>
                    <Bi text={t(`subject.${s}`)} inline />
                  </SubjectChip>
                ))}
              </span>
            </span>
            <span className="mt-1 text-secondary transition-transform duration-150 ease-out group-data-[state=open]:rotate-180">
              <ChevronDownIcon />
            </span>
          </Accordion.Trigger>
        </h3>
      </Accordion.Header>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 pb-3">
        <p className="text-sm tabular-nums text-secondary" aria-live={isNext ? "polite" : undefined}>
          {isLive ? (
            <span className="text-correct">
              <T k="tests.liveNow" /> · <T k={closes.key} v={closes.values} />
            </span>
          ) : isNext ? (
            <T k={countdown.key} v={countdown.values} />
          ) : (
            <span>{time}</span>
          )}
        </p>
        {isLive ? (
          <ButtonLink variant="primary" href={`/tests/${test.id}/start`}>
            <PlayIcon size={16} />
            <T k="tests.start" />
          </ButtonLink>
        ) : (
          <Button variant="primary" disabled title={str("tests.startDisabled")} aria-describedby={`${test.id}-window`}>
            <PlayIcon size={16} />
            <T k="tests.start" />
          </Button>
        )}
        {!isLive ? (
          <p id={`${test.id}-window`} className="basis-full text-xs text-muted">
            <T k="tests.startDisabled" />
          </p>
        ) : null}
      </div>

      <Accordion.Content className="overflow-hidden border-t border-border data-[state=closed]:hidden">
        <div className="space-y-4 p-3 text-sm">
          <p className="text-xs text-secondary">{fullDate}</p>
          <div>
            <p className="font-medium text-primary">
              <T k="tests.chapters" />
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {test.chapters.map((c) => (
                <li key={`${c.subject}-${c.classLevel}-${c.num}`} className="flex gap-2 text-secondary">
                  <span className="shrink-0 tabular-nums text-muted">
                    <T k="tests.chapterRef" v={{ cls: c.classLevel, num: c.num }} inline />
                  </span>
                  <Bi text={c.name} />
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-medium text-primary">
              <T k="tests.marking" />
            </p>
            <ul className="mt-1.5 space-y-1.5 text-secondary">
              {test.marking.map((m) => (
                <li key={m.en}>
                  <Bi text={m} />
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => downloadIcs(test)}>
              <DownloadIcon size={16} />
              <T k="tests.addToCalendar" />
            </Button>
            <Button variant="secondary" aria-pressed={reminderOn} onClick={() => onToggleReminder(test.id)} className={cn(reminderOn && "border-brand")}>
              {reminderOn ? <CheckIcon size={16} /> : <BellIcon size={16} />}
              <T k={reminderOn ? "tests.reminderOn" : "tests.setReminder"} />
            </Button>
          </div>
        </div>
      </Accordion.Content>
    </Accordion.Item>
  );
}
