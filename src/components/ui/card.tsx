import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: "section" | "div" | "article" | "li";
  /** Id of the heading that names this card, so screen readers announce it as a region. */
  labelledBy?: string;
}

export function Card({ as: Tag = "section", labelledBy, className, children, ...rest }: CardProps) {
  return (
    <Tag
      aria-labelledby={labelledBy}
      className={cn("rounded-2xl border border-border bg-surface p-5 md:p-6", className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({ title, titleId, action, className }: { title: ReactNode; titleId?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3", className)}>
      <h2 id={titleId} className="text-xl font-semibold text-primary">
        {title}
      </h2>
      {action}
    </div>
  );
}
