/** A row of filter tabs (one choice, scrolls sideways on phones). */
import { cn } from "@/lib/utils";

type TabsProps<K extends string> = {
  label: string;
  value: K;
  onChange: (key: K) => void;
  options: readonly { key: K; label: string; count?: number }[];
};

export function Tabs<K extends string>({ label, value, onChange, options }: TabsProps<K>) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "min-h-touch shrink-0 rounded-control border px-4 text-sm font-bold transition-colors",
            value === o.key ? "border-fg bg-brand text-brand-fg" : "border-border bg-surface hover:border-fg",
          )}
        >
          {o.label}
          {o.count ? <span className="ml-1.5 font-mono text-xs num">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
