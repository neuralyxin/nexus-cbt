"use client";

import { useCallback, useEffect, useState } from "react";
import type { ClassLevel, ExamTarget, Profile, Stream } from "@/lib/types";

const KEY = "nexus.profile.v1";
const TARGETS: ExamTarget[] = ["UP_BOARD", "JEE_MAIN", "JEE_ADV", "NEET"];

function parse(raw: string | null): Profile | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Profile>;
    const stream: Stream | null = v.stream === "PCM" || v.stream === "PCB" ? v.stream : null;
    const classLevel: ClassLevel | null = v.classLevel === 11 || v.classLevel === 12 ? v.classLevel : null;
    const targets = Array.isArray(v.targets) ? v.targets.filter((t): t is ExamTarget => TARGETS.includes(t)) : [];
    if (!stream || !classLevel || targets.length === 0) return null;
    return { stream, classLevel, targets };
  } catch {
    return null;
  }
}

/** Profile persisted locally in Phase 1; the server-side Profile model replaces this later. */
export function useProfile() {
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      setProfileState(parse(window.localStorage.getItem(KEY)));
    } catch {
      // storage unavailable: behave like a first login
    }
    setHydrated(true);
  }, []);

  const save = useCallback((next: Profile) => {
    setProfileState(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // keep it in memory for this session
    }
  }, []);

  const clear = useCallback(() => {
    setProfileState(null);
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      // ignore
    }
  }, []);

  return { profile, hydrated, save, clear };
}
