"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { adminFetch, field } from "./api";
import { GlossaryTab } from "./glossary-tab";
import { PyqTab } from "./pyq-tab";
import { QueueTab } from "./queue-tab";
import { RechecksTab } from "./rechecks-tab";
import { SyllabusTab } from "./syllabus-tab";
import { UsageTab } from "./usage-tab";

const TABS = [
  ["queue", "Review queue"],
  ["pyq", "Past-year questions"],
  ["rechecks", "Rechecks"],
  ["glossary", "Glossary"],
  ["syllabus", "Syllabus"],
  ["usage", "Usage and cost"],
] as const;

export function AdminApp() {
  const [session, setSession] = useState<"loading" | "disabled" | "login" | "in">("loading");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch("/api/admin/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((s: { enabled: boolean; admin: boolean }) => setSession(!s.enabled ? "disabled" : s.admin ? "in" : "login"))
      .catch(() => setSession("login"));
  }, []);

  const expired = useCallback(() => setSession("login"), []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await adminFetch<{ ok: true }>("login", { method: "POST", body: { token } });
    setBusy(false);
    if (r.ok) {
      setToken("");
      setSession("in");
    } else setError(r.status === 429 ? "Too many attempts. Wait ten minutes and try again." : r.status === 401 ? "That token isn't right." : r.message);
  };

  if (session === "loading") return <main className="mx-auto max-w-xl p-6"><Skeleton className="h-40 w-full" /></main>;

  if (session === "disabled") {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <Card as="div" className="space-y-2"><h1 className="text-xl font-semibold text-primary">Admin panel is switched off</h1><p className="text-secondary">Set <code className="text-primary">ADMIN_TOKEN</code> (at least 20 characters) in the server environment to turn it on.</p></Card>
      </main>
    );
  }

  if (session === "login") {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Card as="div" className="space-y-4">
          <h1 className="text-xl font-semibold text-primary">Admin sign in</h1>
          <form onSubmit={login} className="space-y-3">
            <div><label htmlFor="admin-token" className="mb-1 block text-sm text-secondary">Admin token</label><input id="admin-token" type="password" autoComplete="current-password" value={token} onChange={(e) => setToken(e.target.value)} className={field} required /></div>
            {error ? <p role="alert" className="text-sm text-incorrect">{error}</p> : null}
            <Button type="submit" variant="primary" disabled={busy || token.length === 0}>{busy ? "Signing in…" : "Sign in"}</Button>
          </form>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold text-primary">Nexus CBT admin</h1>
        <Button variant="ghost" onClick={() => void adminFetch("logout", { method: "POST", body: {} }).then(() => setSession("login"))}>Sign out</Button>
      </div>
      <Tabs.Root defaultValue="queue">
        <Tabs.List aria-label="Admin sections" className="mb-4 flex flex-wrap gap-1 rounded-xl border border-border bg-surface-raised p-0.5">
          {TABS.map(([v, label]) => (
            <Tabs.Trigger key={v} value={v} className="min-h-11 rounded-[10px] px-4 text-sm font-medium text-secondary transition-colors duration-150 ease-out hover:text-primary data-[state=active]:bg-surface data-[state=active]:text-primary data-[state=active]:shadow-[inset_0_0_0_1px_var(--border-strong)]">{label}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="queue"><QueueTab onExpired={expired} /></Tabs.Content>
        <Tabs.Content value="pyq"><PyqTab onExpired={expired} /></Tabs.Content>
        <Tabs.Content value="rechecks"><RechecksTab onExpired={expired} /></Tabs.Content>
        <Tabs.Content value="glossary"><GlossaryTab onExpired={expired} /></Tabs.Content>
        <Tabs.Content value="syllabus"><SyllabusTab onExpired={expired} /></Tabs.Content>
        <Tabs.Content value="usage"><UsageTab onExpired={expired} /></Tabs.Content>
      </Tabs.Root>
    </main>
  );
}
