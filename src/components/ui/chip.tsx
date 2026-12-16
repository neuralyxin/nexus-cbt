import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { SubjectId } from "@/lib/types";
import { SubjectIcon } from "./icons";

export const SUBJECT_TEXT_CLASS: Record<SubjectId, string> = {
  physics: "text-physics",
  chemistry: "text-chemistry",
  maths: "text-maths",
  biology: "text-biology",
};

export const SUBJECT_BG_CLASS: Record<SubjectId, string> = {
  physics: "bg-physics",
  chemistry: "bg-chemistry",
  maths: "bg-maths",
  biology: "bg-biology",
};

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-xs text-secondary", className)}>
      {children}
    </span>
  );
}

export function SubjectChip({ subject, children }: { subject: SubjectId; children: ReactNode }) {
  return (
    <Chip>
      <span className={SUBJECT_TEXT_CLASS[subject]}>
        <SubjectIcon subject={subject} size={14} />
      </span>
      {children}
    </Chip>
  );
}
