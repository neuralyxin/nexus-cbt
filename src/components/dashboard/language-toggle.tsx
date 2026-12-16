"use client";

import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useLang } from "@/lib/i18n/use-lang";
import type { LangMode } from "@/lib/types";

const OPTIONS: Array<{ value: LangMode; label: string; lang: string; aria: string }> = [
  { value: "en", label: "EN", lang: "en", aria: "English" },
  { value: "hi", label: "हिं", lang: "hi", aria: "हिन्दी" },
  { value: "both", label: "Both", lang: "en", aria: "English and हिन्दी" },
];

export function LanguageToggle() {
  const { mode, setMode, str } = useLang();
  return (
    <ToggleGroup.Root
      type="single"
      value={mode}
      // Radix emits "" when the active item is pressed again; one option must always stay selected.
      onValueChange={(v) => v && setMode(v as LangMode)}
      aria-label={str("lang.label")}
      className="inline-flex rounded-xl border border-border bg-surface p-0.5"
    >
      {OPTIONS.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          lang={o.lang}
          aria-label={o.aria}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] px-3 text-sm font-medium text-secondary transition-colors duration-150 ease-out hover:text-primary data-[state=on]:bg-surface-raised data-[state=on]:text-primary data-[state=on]:shadow-[inset_0_0_0_1px_var(--border-strong)]"
        >
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
