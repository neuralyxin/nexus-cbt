"use client";

import { useEffect, useRef, useState } from "react";
import { RichText } from "@/components/math/rich-text";
import { T } from "@/components/ui/bi";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/use-lang";
import type { ResponseValue } from "@/lib/offline/attempt-types";
import { downsize, loadPhoto, newPhotoId, removePhoto, savePhoto, syncPhotos } from "@/lib/offline/photos";

const MAX_PHOTOS = 3;

// "‸" marks where the cursor lands after a snippet is inserted.
const SNIPPETS: Array<{ label: string; insert: string; aria: string }> = [
  { label: "a/b", insert: "$\\frac{‸}{}$", aria: "Fraction" },
  { label: "√", insert: "$\\sqrt{‸}$", aria: "Square root" },
  { label: "xⁿ", insert: "^{‸}", aria: "Superscript" },
  { label: "xₙ", insert: "_{‸}", aria: "Subscript" },
  { label: "∫", insert: "$\\int_{‸}^{}$", aria: "Integral" },
  { label: "Σ", insert: "$\\sum_{‸}^{}$", aria: "Sum" },
  { label: "π", insert: "$\\pi$‸", aria: "Pi" },
  { label: "θ", insert: "$\\theta$‸", aria: "Theta" },
  { label: "Δ", insert: "$\\Delta$‸", aria: "Delta" },
  { label: "→", insert: "$\\rightarrow$‸", aria: "Arrow" },
  { label: "H₂O", insert: "$\\ce{‸}$", aria: "Chemical formula" },
];

type Written = Extract<ResponseValue, { kind: "written" }>;

interface Props {
  attemptId: string;
  questionId: string;
  value: Written | null;
  onChange: (next: Written) => void;
  disabled?: boolean;
}

export function WrittenInput({ attemptId, questionId, value, onChange, disabled }: Props) {
  const { str } = useLang();
  const text = value?.text ?? "";
  const photoIds = value?.photoIds ?? [];
  const area = useRef<HTMLTextAreaElement>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [photoError, setPhotoError] = useState<"size" | null>(null);
  const [pending, setPending] = useState(false);

  const insert = (snippet: string) => {
    const el = area.current;
    if (!el) return;
    // An odd number of "$" before the caret means we're already inside a math span, where a nested
    // "$...$" would break it, so insert the snippet bare.
    const insideMath = (text.slice(0, el.selectionStart).match(/\$/g)?.length ?? 0) % 2 === 1;
    const body = insideMath && snippet.startsWith("$") && snippet.lastIndexOf("$") > 0 ? snippet.slice(1, snippet.lastIndexOf("$")) + snippet.slice(snippet.lastIndexOf("$") + 1) : snippet;
    const at = body.indexOf("‸");
    const clean = body.replace("‸", "");
    const start = el.selectionStart;
    const next = text.slice(0, start) + clean + text.slice(el.selectionEnd);
    onChange({ kind: "written", text: next, photoIds });
    const caret = start + (at >= 0 ? at : clean.length);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  // Thumbnails come from the device copy, so they show even while offline.
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    (async () => {
      const next: Record<string, string> = {};
      for (const id of photoIds) {
        const p = await loadPhoto(id);
        if (p) {
          const url = URL.createObjectURL(p.blob);
          urls.push(url);
          next[id] = url;
        }
      }
      if (alive) setThumbs(next);
    })();
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
    // photoIds identity changes every render; the joined key is the real dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoIds.join(",")]);

  // Upload on mount, whenever the list changes, and as soon as the network returns.
  useEffect(() => {
    const run = async () => setPending(!(await syncPhotos(attemptId)));
    void run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [attemptId, photoIds.length]);

  const addPhoto = async (file: File | undefined) => {
    if (!file || photoIds.length >= MAX_PHOTOS) return;
    setPhotoError(null);
    const blob = await downsize(file);
    if (!blob) return setPhotoError("size");
    const id = newPhotoId();
    await savePhoto({ id, attemptId, questionId, blob, uploaded: false });
    onChange({ kind: "written", text, photoIds: [...photoIds, id] });
  };

  const remove = async (id: string) => {
    onChange({ kind: "written", text, photoIds: photoIds.filter((p) => p !== id) });
    await removePhoto(attemptId, id);
  };

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="written-answer" className="mb-2 block text-sm font-medium text-primary">
          <T k="t.written.type" />
        </label>
        <div role="toolbar" aria-label={str("t.written.mathTools")} className="mb-2 flex flex-wrap gap-1.5">
          {SNIPPETS.map((s) => (
            <button
              key={s.aria}
              type="button"
              aria-label={s.aria}
              disabled={disabled}
              onClick={() => insert(s.insert)}
              className="min-h-11 min-w-11 rounded-xl border border-border-strong bg-surface-raised px-3 text-sm text-primary transition-colors duration-150 ease-out hover:bg-surface-hover disabled:opacity-60"
            >
              {s.label}
            </button>
          ))}
        </div>
        <textarea
          id="written-answer"
          ref={area}
          value={text}
          disabled={disabled}
          onChange={(e) => onChange({ kind: "written", text: e.target.value, photoIds })}
          rows={9}
          className="w-full rounded-xl border border-border-strong bg-surface-raised p-3 text-base leading-relaxed text-primary placeholder:text-muted"
          placeholder={str("t.written.placeholder")}
        />
        <p className="mt-1 text-xs text-muted">
          <T k="t.written.mathHint" />
        </p>
      </div>

      {text.includes("$") ? (
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="mb-1 text-xs text-secondary">
            <T k="t.written.preview" />
          </p>
          <RichText text={text} className="text-base text-primary" />
        </div>
      ) : null}

      <div>
        <p className="mb-1 text-sm font-medium text-primary">
          <T k="t.written.photos" />
        </p>
        <p className="mb-2 text-xs text-secondary">
          <T k="t.written.photosHint" v={{ max: MAX_PHOTOS }} />
        </p>
        <div className="flex flex-wrap gap-2">
          <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border-strong bg-surface-raised px-4 text-sm font-medium text-primary hover:bg-surface-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${photoIds.length >= MAX_PHOTOS || disabled ? "pointer-events-none opacity-60" : ""}`}>
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={photoIds.length >= MAX_PHOTOS || disabled} onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            <T k="t.written.camera" />
          </label>
          <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border-strong bg-surface-raised px-4 text-sm font-medium text-primary hover:bg-surface-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${photoIds.length >= MAX_PHOTOS || disabled ? "pointer-events-none opacity-60" : ""}`}>
            <input type="file" accept="image/*" className="sr-only" disabled={photoIds.length >= MAX_PHOTOS || disabled} onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            <T k="t.written.gallery" />
          </label>
        </div>
        {photoError ? (
          <p role="alert" className="mt-2 text-sm text-incorrect">
            <T k="t.written.photoTooBig" />
          </p>
        ) : null}
        {photoIds.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-3">
            {photoIds.map((id, i) => (
              <li key={id} className="w-28">
                {thumbs[id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbs[id]} alt={str("t.written.pageAlt", { n: i + 1 })} className="h-36 w-28 rounded-lg border border-border object-cover" />
                ) : (
                  <div className="flex h-36 w-28 items-center justify-center rounded-lg border border-border bg-surface-raised text-xs text-muted">
                    <T k="t.written.page" v={{ n: i + 1 }} />
                  </div>
                )}
                <Button variant="ghost" onClick={() => void remove(id)} disabled={disabled} className="mt-1 w-full">
                  <T k="t.written.remove" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {pending && photoIds.length > 0 ? (
          <p className="mt-2 text-xs text-secondary">
            <T k="t.written.uploadPending" />
          </p>
        ) : null}
      </div>
    </div>
  );
}
