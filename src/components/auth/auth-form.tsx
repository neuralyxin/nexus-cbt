"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LanguageToggle } from "@/components/dashboard/language-toggle";
import { useAccount } from "@/components/account-provider";
import { T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import { safeNext } from "@/lib/safe-next";

type Mode = "signin" | "signup";
const input = "min-h-12 w-full rounded-xl border border-border-strong bg-surface-raised px-4 text-base text-primary placeholder:text-muted";

const KNOWN = new Set(["invalid_email", "weak_password", "email_taken", "bad_credentials", "locked", "already_signed_in"]);

export function AuthForm({ initialMode, next }: { initialMode: Mode; next: string }) {
  const router = useRouter();
  const { str } = useLang();
  const { refresh } = useAccount();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(mode === "signin" ? "/api/auth/login" : "/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(mode === "signin" ? { email, password } : { email, password, name }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error && KNOWN.has(json.error) ? json.error : "generic");
        return;
      }
      await refresh();
      router.replace(safeNext(next));
      router.refresh();
    } catch {
      setError("network");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-8 md:py-14">
      <div className="mb-4 flex justify-end"><LanguageToggle /></div>
      <Card as="div" className="space-y-6">
        <div role="tablist" aria-label={str("auth.modeLabel")} className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface-raised p-0.5">
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => { setMode(m); setError(null); }}
              className={cn("min-h-11 rounded-[10px] px-3 text-sm font-medium transition-colors duration-150 ease-out", mode === m ? "bg-surface text-primary shadow-[inset_0_0_0_1px_var(--border-strong)]" : "text-secondary hover:text-primary")}
            >
              <T k={`auth.tab.${m}`} />
            </button>
          ))}
        </div>

        <div>
          <h1 className="text-3xl font-semibold text-primary"><T k={`auth.title.${mode}`} /></h1>
          <p className="mt-2 text-sm text-secondary"><T k="auth.keepData" /></p>
        </div>

        <form onSubmit={submit} className="space-y-4" noValidate>
          {mode === "signup" ? (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-sm text-secondary"><T k="auth.name" /></label>
              <input id="auth-name" className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} />
            </div>
          ) : null}
          <div>
            <label htmlFor="auth-email" className="mb-1 block text-sm text-secondary"><T k="auth.email" /></label>
            <input id="auth-email" type="email" inputMode="email" className={input} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" spellCheck={false} required aria-invalid={error === "invalid_email" || error === "email_taken"} aria-describedby={error ? "auth-error" : undefined} />
          </div>
          <div>
            <label htmlFor="auth-password" className="mb-1 block text-sm text-secondary"><T k="auth.password" /></label>
            <div className="flex gap-2">
              <input id="auth-password" type={show ? "text" : "password"} className={input} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required aria-invalid={error === "weak_password" || error === "bad_credentials"} aria-describedby={mode === "signup" ? "auth-hint" : undefined} />
              <Button variant="secondary" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={str(show ? "auth.hide" : "auth.show")}>
                <T k={show ? "auth.hideShort" : "auth.showShort"} />
              </Button>
            </div>
            {mode === "signup" ? <p id="auth-hint" className="mt-1 text-xs text-muted"><T k="auth.passwordHint" /></p> : null}
          </div>

          {error ? (
            <p id="auth-error" role="alert" className="rounded-xl border border-incorrect/50 bg-surface-raised p-3 text-sm text-incorrect">
              <T k={`auth.err.${error}`} />
            </p>
          ) : null}

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || email.trim() === "" || password === ""}>
            <T k={busy ? "auth.working" : `auth.submit.${mode}`} />
          </Button>
        </form>

        {mode === "signin" ? <p className="text-xs text-muted"><T k="auth.noReset" /></p> : null}
      </Card>
    </main>
  );
}
