"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "@/components/account-provider";
import type { DashboardData, Stream } from "@/lib/types";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: Record<Stream, DashboardData> };

/**
 * Loads dashboard data for both streams in one request so switching stream is instant.
 */
export function useDashboard() {
  const { status } = useAccount();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (status !== "ready") return;
    setState({ status: "loading" });
    fetch("/api/dashboard", { cache: "no-store" })
      .then(async res => {
        if (!res.ok) throw new Error("Dashboard unavailable");
        return await res.json() as Record<Stream, DashboardData>;
      })
      .then((data) => !cancelled && setState({ status: "ready", data }))
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [attempt, status]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
