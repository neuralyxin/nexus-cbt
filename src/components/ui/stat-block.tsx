import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from "./icons";

export interface Delta {
  direction: "up" | "down" | "flat";
  /** Whether this direction is good news (lower time per question is good, for example). */
  good: boolean;
  /** Full readable text, e.g. "4 pts higher than last week". */
  text: ReactNode;
}

interface StatBlockProps {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  detail?: ReactNode;
  delta?: Delta;
  className?: string;
}

export function StatBlock({ label, value, unit, detail, delta, className }: StatBlockProps) {
  const Arrow = delta?.direction === "up" ? ArrowUpIcon : delta?.direction === "down" ? ArrowDownIcon : MinusIcon;
  return (
    <div className={cn("rounded-xl border border-border bg-surface-raised p-4", className)}>
      <p className="text-xs text-secondary">{label}</p>
      <p className="mt-1 flex items-baseline gap-1 tabular-nums">
        <span className="text-3xl font-semibold text-primary">{value}</span>
        {unit ? <span className="text-sm text-secondary">{unit}</span> : null}
      </p>
      {detail ? <p className="mt-0.5 text-xs text-secondary tabular-nums">{detail}</p> : null}
      {delta ? (
        <p className={cn("mt-2 flex items-start gap-1.5 text-xs", delta.good ? "text-correct" : "text-incorrect")}>
          <Arrow size={14} className="mt-[3px] shrink-0" />
          <span>{delta.text}</span>
        </p>
      ) : null}
    </div>
  );
}
