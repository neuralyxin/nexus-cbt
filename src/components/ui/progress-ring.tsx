import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface ProgressRingProps {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  /** Full text alternative, e.g. "2 of 3 tests done today". */
  label: string;
  children?: ReactNode;
  className?: string;
  /** Tailwind stroke colour class for the filled arc. */
  colorClass?: string;
}

export function ProgressRing({ value, max, size = 96, stroke = 8, label, children, className, colorClass = "stroke-brand" }: ProgressRingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-[var(--border-strong)]" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className={cn(colorClass, "transition-[stroke-dashoffset] duration-200 ease-out")}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">{children}</div>
    </div>
  );
}
