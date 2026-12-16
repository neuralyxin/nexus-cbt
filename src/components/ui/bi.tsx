"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { Bilingual } from "@/lib/types";

interface BiProps {
  text: Bilingual;
  /** Keep both languages on one line ("English · हिन्दी") instead of stacking. Use in chips and cells. */
  inline?: boolean;
  className?: string;
}

/** Renders text in the selected language. In "both" mode Hindi sits under English in the secondary colour. */
export function Bi({ text, inline, className }: BiProps) {
  const { mode } = useLang();
  if (mode === "en") return <span className={className}>{text.en}</span>;
  if (mode === "hi") {
    return (
      <span lang="hi" className={className}>
        {text.hi}
      </span>
    );
  }
  if (inline) {
    return (
      <span className={className}>
        {text.en}
        <span aria-hidden="true"> · </span>
        <span lang="hi" className="text-secondary">
          {text.hi}
        </span>
      </span>
    );
  }
  return (
    <span className={cn("block", className)}>
      <span className="block">{text.en}</span>
      <span lang="hi" className="block text-secondary">
        {text.hi}
      </span>
    </span>
  );
}

/** Translated UI string by message key. */
export function T({ k, v, inline, className }: { k: string; v?: Record<string, string | number | Bilingual>; inline?: boolean; className?: string }): ReactNode {
  const { t } = useLang();
  return <Bi text={t(k, v)} inline={inline} className={className} />;
}
