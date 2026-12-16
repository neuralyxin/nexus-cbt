"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export interface AccountInfo {
  email: string;
  name: string | null;
}

interface AccountState {
  /** "loading" until the first answer arrives; the app treats that like a guest so nothing flashes. */
  status: "loading" | "ready";
  account: AccountInfo | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AccountState>({ status: "loading", account: null, refresh: async () => {}, signOut: async () => {} });

export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AccountState["status"]>("loading");
  const [account, setAccount] = useState<AccountInfo | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/auth/me", { cache: "no-store" });
      const d = r.ok ? ((await r.json()) as { account: AccountInfo | null }) : { account: null };
      setAccount(d.account);
    } catch {
      // offline: keep whatever we knew; the app works as before
    }
    setStatus("ready");
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // the cookie is cleared server-side on the next successful request anyway
    }
    try {
      // The "Continue" card points at a test that belongs to the account, so it must not outlive the session.
      window.localStorage.removeItem("nexus.active.v1");
    } catch {
      // ignore
    }
    // A full load resets every piece of in-memory state that belonged to the account.
    window.location.assign("/");
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ status, account, refresh, signOut }), [status, account, refresh, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAccount = () => useContext(Ctx);
