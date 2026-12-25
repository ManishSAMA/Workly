"use client";
/**
 * Toasts: one short line about what just happened ("Offer sent"). `useToast()` gives
 * `toast(text)` and `toast(text, "error")`. At most three show; each leaves after a few seconds.
 * The region is always in the page, so screen readers announce new lines (errors at once).
 */
import { AnimatePresence, m } from "motion/react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { duration, ease } from "@/components/motion/tokens";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

type Tone = "success" | "error";
type Item = { id: number; text: string; tone: Tone };
const SHOW_MS: Record<Tone, number> = { success: 4000, error: 7000 };

const ToastContext = createContext<(text: string, tone?: Tone) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const nextId = useRef(0);
  const remove = useCallback((id: number) => setItems((all) => all.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (text: string, tone: Tone = "success") => {
      const id = nextId.current++;
      setItems((all) => [...all.filter((x) => x.text !== text), { id, text, tone }].slice(-3));
      setTimeout(() => remove(id), SHOW_MS[tone]);
    },
    [remove],
  );
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 md:bottom-6"
      >
        <AnimatePresence>
          {items.map((x) => (
            <m.button
              key={x.id}
              type="button"
              role={x.tone === "error" ? "alert" : "status"}
              onClick={() => remove(x.id)}
              layout
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.base, ease: ease.standard }}
              className={cn(
                "pointer-events-auto flex min-h-touch max-w-md items-center gap-3 rounded-control border border-fg px-4 py-3 text-left text-sm font-bold shadow-hard",
                x.tone === "error" ? "bg-danger text-danger-fg" : "bg-surface text-fg",
              )}
            >
              <Icon name={x.tone === "error" ? "alert" : "check"} className={cn("h-5 w-5 shrink-0", x.tone === "success" && "text-success")} />
              {x.text}
            </m.button>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
