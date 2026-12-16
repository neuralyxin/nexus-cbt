import type { ReactNode } from "react";

export interface StackedSegment {
  id: string;
  label: ReactNode;
  value: number;
  /** CSS colour, usually a token such as var(--mistake-conceptual). */
  color: string;
}

interface StackedBarProps {
  segments: StackedSegment[];
  /** One-sentence text summary read by screen readers, e.g. "63 mistakes: 24 conceptual, ...". */
  summary: string;
  tableToggleLabel: ReactNode;
  labelHeader: ReactNode;
  countHeader: ReactNode;
  shareHeader: ReactNode;
}

export function StackedBar({ segments, summary, tableToggleLabel, labelHeader, countHeader, shareHeader }: StackedBarProps) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const visible = segments.filter((s) => s.value > 0);

  return (
    <div>
      <div role="img" aria-label={summary} className="flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-surface-raised">
        {visible.map((s) => (
          <div key={s.id} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} />
        ))}
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {segments.map((s) => (
          <li key={s.id} className="flex items-start gap-2 text-sm">
            <span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 text-primary">{s.label}</span>
            <span className="font-medium tabular-nums text-primary">{s.value}</span>
          </li>
        ))}
      </ul>

      <details className="mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-secondary underline-offset-4 hover:text-primary hover:underline">{tableToggleLabel}</summary>
        <table className="mt-1 w-full text-left text-sm tabular-nums">
          <caption className="sr-only">{summary}</caption>
          <thead className="text-xs text-secondary">
            <tr>
              <th scope="col" className="py-1 pr-3 font-medium">{labelHeader}</th>
              <th scope="col" className="py-1 pr-3 font-medium">{countHeader}</th>
              <th scope="col" className="py-1 font-medium">{shareHeader}</th>
            </tr>
          </thead>
          <tbody>
            {segments.map((s) => (
              <tr key={s.id} className="border-t border-border">
                <th scope="row" className="py-1.5 pr-3 font-normal text-primary">{s.label}</th>
                <td className="py-1.5 pr-3">{s.value}</td>
                <td className="py-1.5">{total > 0 ? Math.round((s.value / total) * 100) : 0}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
