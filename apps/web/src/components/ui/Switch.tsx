/** On/off switch with its label and hint; the whole row is the tap target. */
import { useId } from "react";
import { cn } from "@/lib/utils";

type SwitchProps = { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void };

export function Switch({ label, hint, checked, disabled, onChange }: SwitchProps) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={id}
      aria-describedby={hint ? `${id}-hint` : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span id={id} className="block font-bold">{label}</span>
        {hint ? <span id={`${id}-hint`} className="block text-sm text-muted">{hint}</span> : null}
      </span>
      <span className={cn("relative h-8 w-14 shrink-0 rounded-full border border-fg transition-colors duration-200", checked ? "bg-success" : "bg-surface-2")}>
        <span className={cn("absolute top-1 h-[1.3rem] w-[1.3rem] rounded-full border border-fg bg-surface transition-[left] duration-200 ease-standard", checked ? "left-[calc(100%-1.6rem)]" : "left-1")} />
      </span>
    </button>
  );
}
