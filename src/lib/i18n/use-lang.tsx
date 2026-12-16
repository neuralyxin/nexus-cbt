"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createTranslator } from "next-intl";
import type { Bilingual, LangMode, Locale } from "@/lib/types";
import en from "./messages/en.json";
import hi from "./messages/hi.json";

const STORAGE_KEY = "nexus.lang.v1";

/** A value may itself be bilingual (a student's name), in which case each locale gets its own half. */
type Values = Record<string, string | number | Bilingual>;
type Translator = (key: string, values?: Record<string, string | number>) => string;

function forLocale(values: Values | undefined, locale: Locale): Record<string, string | number> | undefined {
  if (!values) return undefined;
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "object" ? v[locale] : v]));
}

const translators: Record<Locale, Translator> = {
  en: createTranslator({ locale: "en", messages: en }) as unknown as Translator,
  hi: createTranslator({ locale: "hi", messages: hi }) as unknown as Translator,
};

interface LangContextValue {
  mode: LangMode;
  setMode: (mode: LangMode) => void;
  /** Both translations of a UI string, for rendering with <Bi>. */
  t: (key: string, values?: Values) => Bilingual;
  /** One plain string for aria-labels and attributes; "both" falls back to English. */
  str: (key: string, values?: Values) => string;
  /** Pick from user content (chapter names etc.) the same way. */
  pick: (text: Bilingual) => string;
}

const LangContext = createContext<LangContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<LangMode>("both");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "hi" || saved === "both") setModeState(saved);
    } catch {
      // storage unavailable (private window): stay on the default
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = mode === "hi" ? "hi" : "en";
  }, [mode]);

  const setMode = useCallback((next: LangMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<LangContextValue>(() => {
    const pickLocale: Locale = mode === "hi" ? "hi" : "en";
    return {
      mode,
      setMode,
      t: (key, values) => ({ en: translators.en(key, forLocale(values, "en")), hi: translators.hi(key, forLocale(values, "hi")) }),
      str: (key, values) => translators[pickLocale](key, forLocale(values, pickLocale)),
      pick: (text) => text[pickLocale],
    };
  }, [mode, setMode]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used inside <LanguageProvider>");
  return ctx;
}
