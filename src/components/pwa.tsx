"use client";

import { useEffect, useState } from "react";
import { T } from "@/components/ui/bi";

/** Registers the service worker in production only; in dev it would serve stale bundles. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // offline support is an enhancement; the app works without it
    });
  }, []);
  return null;
}

/** Calm, non-blocking notice while the connection is down. */
export function OfflineBanner() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  return (
    <div role="status" aria-live="polite">
      {online ? null : (
        <p className="border-b border-border bg-surface-raised px-4 py-3 text-center text-sm text-primary">
          <T k="offline.banner" />
        </p>
      )}
    </div>
  );
}
