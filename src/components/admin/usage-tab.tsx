"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { adminFetch } from "./api";

interface Usage {
  caps: { perUserUsd: number; globalUsd: number };
  todayUsd: number;
  daily: Array<{ day: string; kind: string; calls: number; tokensIn: number; tokensOut: number; usd: number }>;
  topUsers: Array<{ user: string; usd: number }>;
  bank: Array<{ source: string; status: string; count: number }>;
  flagsOpen: number;
  rechecksOpen: number;
  tests7: number;
  submitted7: number;
}

const usd = (n: number) => `$${n.toFixed(n < 0.01 ? 4 : 2)}`;

export function UsageTab({ onExpired }: { onExpired: () => void }) {
  const [u, setU] = useState<Usage | null>(null);
  useEffect(() => {
    void adminFetch<Usage>("usage", undefined, onExpired).then((r) => r.ok && setU(r.data));
  }, [onExpired]);

  const byDay = useMemo(() => {
    const m = new Map<string, { calls: number; usd: number; kinds: string[] }>();
    for (const r of u?.daily ?? []) {
      const d = m.get(r.day) ?? { calls: 0, usd: 0, kinds: [] };
      d.calls += r.calls;
      d.usd += r.usd;
      d.kinds.push(`${r.kind} ${r.calls}`);
      m.set(r.day, d);
    }
    return [...m.entries()];
  }, [u]);

  if (!u) return <Skeleton className="h-56 w-full" />;
  const pct = Math.min(100, (u.todayUsd / u.caps.globalUsd) * 100);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[["Spent today (UTC)", usd(u.todayUsd)], ["Tests built, 7 days", String(u.tests7)], ["Tests submitted, 7 days", String(u.submitted7)], ["Needs attention", `${u.flagsOpen} reports · ${u.rechecksOpen} rechecks`]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-border bg-surface-raised p-4"><p className="text-xs text-secondary">{k}</p><p className="mt-1 text-xl font-semibold tabular-nums text-primary">{v}</p></div>
        ))}
      </div>

      <Card as="section" labelledBy="cap-title" className="!p-4">
        <h3 id="cap-title" className="text-base font-semibold text-primary">Daily cost cap</h3>
        <p className="mt-1 text-sm text-secondary tabular-nums">{usd(u.todayUsd)} of {usd(u.caps.globalUsd)} global cap ({Math.round(pct)}%). Each student is limited to {usd(u.caps.perUserUsd)} a day.</p>
        <div role="progressbar" aria-label="Share of the global daily cap used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className="mt-2 h-2 overflow-hidden rounded-full bg-surface-raised"><div className={`h-full rounded-full ${pct > 80 ? "bg-incorrect" : "bg-brand"}`} style={{ width: `${pct}%` }} /></div>
        {u.topUsers.length > 0 ? <p className="mt-2 text-xs text-muted">Highest today: {u.topUsers.map((t) => `${t.user} ${usd(t.usd)}`).join(" · ")}</p> : null}
      </Card>

      <div role="region" aria-label="Spend by day, scrolls sideways" tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm tabular-nums">
          <caption className="sr-only">Model calls and cost for each of the last 14 days</caption>
          <thead className="bg-surface-raised text-xs text-secondary"><tr><th scope="col" className="px-3 py-2 font-medium">Day</th><th scope="col" className="px-3 py-2 font-medium">Calls</th><th scope="col" className="px-3 py-2 font-medium">Cost</th><th scope="col" className="px-3 py-2 font-medium">By purpose</th></tr></thead>
          <tbody>{byDay.map(([day, d]) => <tr key={day} className="border-t border-border align-top"><th scope="row" className="px-3 py-2 font-normal text-primary">{day}</th><td className="px-3 py-2">{d.calls}</td><td className="px-3 py-2">{usd(d.usd)}</td><td className="px-3 py-2 text-xs text-secondary">{d.kinds.join(" · ")}</td></tr>)}</tbody>
        </table>
      </div>

      <div role="region" aria-label="Question bank, scrolls sideways" tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[360px] border-collapse text-left text-sm tabular-nums">
          <caption className="sr-only">Questions in the bank by source and status</caption>
          <thead className="bg-surface-raised text-xs text-secondary"><tr><th scope="col" className="px-3 py-2 font-medium">Source</th><th scope="col" className="px-3 py-2 font-medium">Status</th><th scope="col" className="px-3 py-2 font-medium">Questions</th></tr></thead>
          <tbody>{[...u.bank].sort((a, b) => a.source.localeCompare(b.source) || a.status.localeCompare(b.status)).map((b) => <tr key={`${b.source}-${b.status}`} className="border-t border-border"><th scope="row" className="px-3 py-2 font-normal text-primary">{b.source === "pyq" ? "Past-year" : "AI-generated"}</th><td className="px-3 py-2">{b.status}</td><td className="px-3 py-2">{b.count}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
