/** Friendly message for an empty list, with the next step as `action` when there is one. */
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
    <div className="flex flex-col items-center gap-3 rounded-card bg-surface-2 px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-control bg-brand-soft text-brand" aria-hidden="true">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <h2 className="text-lg font-bold text-balance">{title}</h2>
      {body ? <p className="max-w-md text-sm text-muted text-pretty">{body}</p> : null}
      {action}
    </div>
  );
}
