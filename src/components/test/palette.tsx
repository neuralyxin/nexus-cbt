"use client";

import { T } from "@/components/ui/bi";
import { CheckIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { useLang } from "@/lib/i18n/use-lang";
import type { AnswerState } from "@/lib/offline/attempt-types";

// NTA legend. State is carried by shape and label as well as colour:
//   not visited = plain square, not answered = tab with flat top, answered = tab with flat bottom,
//   marked = circle, answered & marked = circle with a tick.
const SHAPE: Record<AnswerState, string> = {
  not_visited: "rounded-md border-border-strong bg-surface-raised text-secondary",
  not_answered: "rounded-b-md rounded-t-2xl border-incorrect bg-surface text-incorrect",
  answered: "rounded-t-md rounded-b-2xl border-correct bg-surface text-correct",
  marked: "rounded-full border-review bg-surface text-review",
  answered_marked: "rounded-full border-review bg-surface text-review",
};

export const STATE_ORDER: AnswerState[] = ["not_visited", "not_answered", "answered", "marked", "answered_marked"];

function Swatch({ state }: { state: AnswerState }) {
  return (
    <span aria-hidden="true" className={cn("relative flex size-7 shrink-0 items-center justify-center border-2 text-xs", SHAPE[state])}>
      {state === "answered_marked" ? <CheckIcon size={14} strokeWidth={3} className="text-correct" /> : null}
    </span>
  );
}

interface PaletteProps {
  states: AnswerState[];
  current: number;
  onJump: (index: number) => void;
}

export function Palette({ states, current, onJump }: PaletteProps) {
  const { str } = useLang();
  const counts = Object.fromEntries(STATE_ORDER.map((s) => [s, states.filter((x) => x === s).length])) as Record<AnswerState, number>;

  return (
    <nav aria-label={str("t.palette")} className="space-y-4">
      <ul className="grid grid-cols-1 gap-x-3 gap-y-1.5 text-xs text-secondary">
        {STATE_ORDER.map((s) => (
          <li key={s} className="flex items-center gap-2">
            <Swatch state={s} />
            <span className="flex-1"><T k={`t.state.${s}`} inline /></span>
            <span className="font-medium tabular-nums text-primary">{counts[s]}</span>
          </li>
        ))}
      </ul>

      <ol className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">
        {states.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => onJump(i)}
              aria-current={i === current ? "true" : undefined}
              aria-label={`${str("t.questionN", { n: i + 1 })}: ${str(`t.state.${s}`)}`}
              className={cn(
                "relative flex min-h-11 w-full items-center justify-center border-2 text-sm font-medium tabular-nums transition-colors duration-150 ease-out hover:bg-surface-hover",
                SHAPE[s],
                i === current && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
              )}
            >
              {i + 1}
              {s === "answered_marked" ? <CheckIcon size={12} strokeWidth={3} className="absolute -right-0.5 -top-0.5 rounded-full bg-surface text-correct" /> : null}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
