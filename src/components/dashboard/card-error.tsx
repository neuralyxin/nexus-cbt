"use client";

import type { ReactNode } from "react";
import { T } from "@/components/ui/bi";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";

/** Stands in for any data card when the load fails, keeping the grid intact. */
export function CardError({ title, onRetry, className }: { title: ReactNode; onRetry: () => void; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader title={title} />
      <ErrorState title={<T k="error.title" />} body={<T k="error.body" />} retryLabel={<T k="error.retry" />} onRetry={onRetry} />
    </Card>
  );
}
