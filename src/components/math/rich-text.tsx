"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useLang } from "@/lib/i18n/use-lang";
import { cn } from "@/lib/cn";
import type { Bilingual, LangMode } from "@/lib/types";

type Katex = typeof import("katex").default;

// KaTeX, its chemistry extension and its stylesheet are loaded on first use, so screens without
// maths (the dashboard) never pay for them.
let katexPromise: Promise<Katex> | null = null;
function loadKatex(): Promise<Katex> {
  katexPromise ??= (async () => {
    const [{ default: katex }] = await Promise.all([import("katex"), import("katex/contrib/mhchem"), import("katex/dist/katex.min.css")]);
    return katex;
  })();
  return katexPromise;
}

type Segment = { kind: "text"; value: string } | { kind: "math"; value: string; display: boolean };

/** Splits "text $x^2$ and $$\int f$$" into text and math segments. */
export function splitMath(source: string): Segment[] {
  const out: Segment[] = [];
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let last = 0;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    if (m.index > last) out.push({ kind: "text", value: source.slice(last, m.index) });
    out.push({ kind: "math", value: (m[1] ?? m[2] ?? "").trim(), display: m[1] !== undefined });
    last = m.index + m[0].length;
  }
  if (last < source.length) out.push({ kind: "text", value: source.slice(last) });
  return out;
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const segments = useMemo(() => splitMath(text), [text]);
  const hasMath = segments.some((s) => s.kind === "math");
  const [katex, setKatex] = useState<Katex | null>(null);

  useEffect(() => {
    if (!hasMath) return;
    let alive = true;
    loadKatex().then((k) => alive && setKatex(k)).catch(() => {
      // stylesheet or chunk failed (offline): the raw TeX below stays readable
    });
    return () => {
      alive = false;
    };
  }, [hasMath]);

  return (
    <span className={cn("whitespace-pre-wrap", className)}>
      {segments.map((s, i) => {
        if (s.kind === "text") return <Fragment key={i}>{s.value}</Fragment>;
        if (!katex) return <code key={i} className="rounded bg-surface-raised px-1 font-mono text-[0.9em]">{s.value}</code>;
        // Rendered by KaTeX with trust disabled; output includes MathML so screen readers can read it.
        const html = katex.renderToString(s.value, { throwOnError: false, displayMode: s.display, trust: false, strict: "ignore", output: "htmlAndMathml" });
        return s.display ? <span key={i} className="my-2 block overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} /> : <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </span>
  );
}

/** Like <Bi>, but each language is rendered with maths support. `mode` overrides the global language. */
export function RichBi({ text, mode: override, className }: { text: Bilingual; mode?: LangMode; className?: string }) {
  const { mode: global } = useLang();
  const mode = override ?? global;
  if (mode === "en") return <RichText text={text.en} className={className} />;
  if (mode === "hi") return <span lang="hi"><RichText text={text.hi} className={className} /></span>;
  return (
    <span className={cn("block", className)}>
      <RichText text={text.en} className="block" />
      <span lang="hi" className="mt-1 block text-secondary">
        <RichText text={text.hi} />
      </span>
    </span>
  );
}
