"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Two-step destructive action without a native dialog: the first press arms it, the second confirms. */
export function ConfirmButton({ label, confirmLabel = "Confirm delete", onConfirm, ariaLabel }: { label: string; confirmLabel?: string; onConfirm: () => void; ariaLabel?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(id);
  }, [armed]);
  return (
    <Button
      variant={armed ? "secondary" : "ghost"}
      className={armed ? "border-incorrect text-incorrect" : ""}
      aria-label={armed ? `${confirmLabel}${ariaLabel ? `: ${ariaLabel}` : ""}` : ariaLabel ? `${label} ${ariaLabel}` : label}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : label}
    </Button>
  );
}
