/** Friendly message for an empty list or a screen that is not built yet. */
import type { ReactNode } from "react";

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border px-6 py-12 text-center">
      <div className="h-12 w-12 rounded-full bg-brand-soft" aria-hidden="true" />
      <h2 className="text-lg font-semibold">{title}</h2>
      {body ? <p className="max-w-md text-sm text-muted">{body}</p> : null}
      {action}
    </div>
  );
}
