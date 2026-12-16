"use client";

import { useCallback, useEffect, useState } from "react";

/** Local calendar day as YYYY-MM-DD, used to reset per-day state at local midnight. */
export function todayKey(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * JSON state persisted in localStorage. Starts at `initial` so server and client markup agree,
 * then loads the saved value after mount. `validate` rejects stale or corrupt saves.
 */
export function useStored<T>(key: string, initial: T, validate: (v: unknown) => v is T): [T, (next: T | ((prev: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (validate(parsed)) setValue(parsed);
      }
    } catch {
      // unreadable storage: keep the initial value
    }
    setHydrated(true);
    // validate is a stable module-level function at every call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          // keep in memory for this session
        }
        return resolved;
      });
    },
    [key],
  );

  return [value, set, hydrated];
}
