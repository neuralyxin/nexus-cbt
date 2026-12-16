"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount } from "@/components/account-provider";
import { T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { useLang } from "@/lib/i18n/use-lang";

const input = "min-h-12 w-full rounded-xl border border-border-strong bg-surface-raised px-4 text-base text-primary";

export function AccountScreen() {
  const { str } = useLang();
  const { status, account, signOut } = useAccount();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; key: string } | null>(null);

  if (status === "loading") return <main className="mx-auto max-w-md px-4 py-10"><Skeleton className="h-48 w-full" /></main>;

  if (!account) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <Card as="div" className="space-y-4">
          <h1 className="text-xl font-semibold text-primary"><T k="auth.account.guestTitle" /></h1>
          <p className="text-secondary"><T k="auth.guestNudge.body" /></p>
          <Link href="/signin?mode=signup&next=/account" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-medium text-bg"><T k="auth.guestNudge.cta" /></Link>
        </Card>
      </main>
    );
  }

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/auth/password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ current, next }) });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setResult({ ok: true, key: "auth.pw.done" });
        setCurrent("");
        setNext("");
      } else setResult({ ok: false, key: json.error === "wrong_password" ? "auth.pw.wrong" : json.error === "weak_password" ? "auth.err.weak_password" : "auth.err.generic" });
    } catch {
      setResult({ ok: false, key: "auth.err.network" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md space-y-4 px-4 py-8 md:py-12">
      <Link href="/" className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm text-secondary hover:bg-surface-raised hover:text-primary">← <T k="b.back" inline /></Link>
      <Card as="section" labelledBy="acct-title" className="space-y-2">
        <h1 id="acct-title" className="text-3xl font-semibold text-primary"><T k="auth.account.title" /></h1>
        <p className="text-sm text-secondary">{account.name ? <span className="mr-2 text-primary">{account.name}</span> : null}<span className="break-all">{account.email}</span></p>
      </Card>

      <Card as="section" labelledBy="pw-title" className="space-y-4">
        <h2 id="pw-title" className="text-xl font-semibold text-primary"><T k="auth.pw.title" /></h2>
        <form onSubmit={change} className="space-y-3">
          <div><label htmlFor="pw-cur" className="mb-1 block text-sm text-secondary"><T k="auth.pw.current" /></label><input id="pw-cur" type="password" autoComplete="current-password" className={input} value={current} onChange={(e) => setCurrent(e.target.value)} required /></div>
          <div><label htmlFor="pw-new" className="mb-1 block text-sm text-secondary"><T k="auth.pw.new" /></label><input id="pw-new" type="password" autoComplete="new-password" minLength={8} className={input} value={next} onChange={(e) => setNext(e.target.value)} required aria-describedby="pw-hint" /><p id="pw-hint" className="mt-1 text-xs text-muted"><T k="auth.passwordHint" /></p></div>
          {result ? <p role={result.ok ? "status" : "alert"} className={`rounded-xl border bg-surface-raised p-3 text-sm ${result.ok ? "border-correct text-correct" : "border-incorrect/50 text-incorrect"}`}><T k={result.key} /></p> : null}
          <Button type="submit" variant="primary" disabled={busy || !current || !next}><T k={busy ? "auth.working" : "auth.pw.submit"} /></Button>
        </form>
        <p className="text-xs text-muted"><T k="auth.pw.note" /></p>
      </Card>

      <Button variant="secondary" onClick={() => void signOut()} aria-label={str("auth.menu.signout")}><T k="auth.menu.signout" /></Button>
    </main>
  );
}
