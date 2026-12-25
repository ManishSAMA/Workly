/** Multi-line text field: the same label, hint and error wiring as Input, with a live counter. */
import { useId, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string };

export function Textarea({ label, error, hint, className, id, value, maxLength, rows = 4, ...props }: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const note = error ?? hint;
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-sm font-semibold">{label}</label>
      <textarea
        id={fieldId}
        rows={rows}
        value={value}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={note ? `${fieldId}-note` : undefined}
        className={cn(
          "w-full rounded-control border border-border bg-surface px-4 py-3 text-base transition-colors",
          "placeholder:text-muted hover:border-muted/60 focus:border-brand",
          error && "border-danger",
          className,
        )}
        {...props}
      />
      <div className="flex justify-between gap-3 text-sm">
        <p id={`${fieldId}-note`} className={error ? "text-danger" : "text-muted"}>{note}</p>
        {maxLength && typeof value === "string" ? (
          <span aria-hidden="true" className="shrink-0 text-muted num">{value.length}/{maxLength}</span>
        ) : null}
      </div>
    </div>
  );
}
