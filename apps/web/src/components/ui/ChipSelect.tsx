/** Pick any number of short options (skills). Each chip is a toggle button. */
import { cn } from "@/lib/utils";

type ChipSelectProps = {
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
};

export function ChipSelect({ label, options, value, onChange }: ChipSelectProps) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button
              type="button"
              key={o.value}
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}
              className={cn("min-h-touch rounded-control border px-4 text-sm transition-colors", on ? "border-fg bg-brand font-bold text-brand-fg" : "border-border bg-surface hover:border-fg")}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
