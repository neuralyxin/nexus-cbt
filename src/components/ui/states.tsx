import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AlertIcon, RetryIcon } from "./icons";
import { Button } from "./button";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton", className)} />;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border-strong p-5">
      {icon ? <span className="text-secondary">{icon}</span> : null}
      <div>
        <p className="font-medium text-primary">{title}</p>
        {body ? <p className="mt-1 text-sm text-secondary">{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({ title, body, retryLabel, onRetry }: { title: ReactNode; body: ReactNode; retryLabel: ReactNode; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-border-strong bg-surface-raised p-5">
      <span className="text-incorrect">
        <AlertIcon />
      </span>
      <div>
        <p className="font-medium text-primary">{title}</p>
        <p className="mt-1 text-sm text-secondary">{body}</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        <RetryIcon size={16} />
        {retryLabel}
      </Button>
    </div>
  );
}
