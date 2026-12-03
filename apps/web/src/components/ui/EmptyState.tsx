/** Friendly message for an empty list or a screen that is not built yet. */
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export function EmptyState({
  title,
  body,
  action,
  icon = "search",
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: IconName;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand" aria-hidden="true">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <h2 className="text-lg font-semibold text-balance">{title}</h2>
      {body ? <p className="max-w-md text-sm text-muted text-pretty">{body}</p> : null}
      {action}
    </div>
  );
}
