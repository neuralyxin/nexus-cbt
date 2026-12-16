"use client";

/** Fetch wrapper for the admin API: JSON in/out, and a callback when the session has expired. */
export async function adminFetch<T>(path: string, init?: { method?: string; body?: unknown }, onExpired?: () => void): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  try {
    const res = await fetch(`/api/admin/${path}`, { method: init?.method ?? "GET", headers: init?.body ? { "content-type": "application/json" } : undefined, body: init?.body ? JSON.stringify(init.body) : undefined, cache: "no-store" });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string };
    if (res.status === 401) onExpired?.();
    if (!res.ok) return { ok: false, status: res.status, message: json.message ?? json.error ?? `Request failed (${res.status})`, ...(json as { problems?: string[] }).problems ? { problems: (json as { problems?: string[] }).problems } : {} } as { ok: false; status: number; message: string };
    return { ok: true, data: json };
  } catch {
    return { ok: false, status: 0, message: "No connection. Please try again." };
  }
}

export const field = "min-h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-base text-primary";
