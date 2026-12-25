"use client";
/** A request failed: what went wrong in plain words, and a button to try again. */
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";
import { Button } from "./Button";
import { Icon } from "./Icon";

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const tc = useTranslations("common2");
  const L = useLabels();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-card border border-danger bg-surface p-5 sm:flex-row sm:items-center">
      <Icon name="alert" className="h-6 w-6 shrink-0 text-danger" />
      <p className="flex-1 font-semibold">{L.error(error)}</p>
      {onRetry ? <Button variant="secondary" onClick={onRetry}>{tc("retry")}</Button> : null}
    </div>
  );
}
