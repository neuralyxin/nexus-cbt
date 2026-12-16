"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { activeSyllabusVersion, setActiveSyllabus, type SyllabusChapter } from "@/data/syllabus";

const VersionContext = createContext<string>("");

/**
 * Loads the active syllabus once at startup and swaps it into the shared dataset. If the request fails (offline,
 * server hiccup) the built-in copy stays, which is the same content unless an admin has edited it.
 */
export function SyllabusProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(activeSyllabusVersion());

  useEffect(() => {
    let alive = true;
    fetch("/api/syllabus", { cache: "no-cache" })
      .then((r) => (r.ok ? (r.json() as Promise<{ version: string; chapters: SyllabusChapter[] }>) : null))
      .then((d) => {
        if (!alive || !d?.chapters?.length || d.version === activeSyllabusVersion()) return;
        setActiveSyllabus(d.version, d.chapters);
        setVersion(d.version);
      })
      .catch(() => {
        // keep the built-in syllabus
      });
    return () => {
      alive = false;
    };
  }, []);

  return <VersionContext.Provider value={version}>{children}</VersionContext.Provider>;
}

/** Call from any component that reads syllabus names, so it re-renders if a newer version arrives. */
export function useSyllabusVersion(): string {
  return useContext(VersionContext);
}
