"use client";
/**
 * Six single-digit boxes for the OTP code.
 *
 * - Typing moves to the next box; Backspace on an empty box moves back.
 * - Pasting "482913" (or an SMS autofill, autocomplete="one-time-code") fills every box.
 * - Each box pops slightly when it receives a digit; `shake` wiggles the row after a wrong code.
 *   Both animations are skipped under reduced motion.
 */
import { motion, useAnimationControls } from "motion/react";
import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { useReducedMotionSafe } from "@/components/motion/useReducedMotionSafe";
import { cn } from "@/lib/utils";

const LENGTH = 6;

type Props = {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  label: string;
  invalid?: boolean;
  shakeKey?: number; // change it to replay the shake
  disabled?: boolean;
};

export function OtpInput({ value, onChange, onComplete, label, invalid, shakeKey = 0, disabled }: Props) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const controls = useAnimationControls();
  const reduced = useReducedMotionSafe();

  useEffect(() => {
    if (shakeKey > 0 && !reduced) void controls.start({ x: [0, -8, 8, -6, 6, 0], transition: { duration: 0.35 } });
  }, [shakeKey, reduced, controls]);

  function set(next: string) {
    const digits = next.replace(/\D/g, "").slice(0, LENGTH);
    onChange(digits);
    if (digits.length === LENGTH) onComplete?.(digits);
    refs.current[Math.min(digits.length, LENGTH - 1)]?.focus();
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !value[i] && i > 0) {
      e.preventDefault();
      set(value.slice(0, i - 1));
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < LENGTH - 1) refs.current[i + 1]?.focus();
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    set(e.clipboardData.getData("text"));
  }

  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 block text-sm font-medium">{label}</legend>
      <motion.div animate={controls} className="flex justify-between gap-2">
        {Array.from({ length: LENGTH }, (_, i) => (
          <motion.input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            aria-label={`${label} ${i + 1}`}
            aria-invalid={invalid}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={i === 0 ? LENGTH : 1}
            value={value[i] ?? ""}
            animate={value[i] && !reduced ? { scale: [1, 1.08, 1] } : { scale: 1 }}
            transition={{ duration: 0.18 }}
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, "");
              if (typed.length > 1) set(typed); // autofill into the first box
              else set(value.slice(0, i) + typed + value.slice(i + 1));
            }}
            onKeyDown={(e) => onKeyDown(i, e)}
            onPaste={onPaste}
            onFocus={(e) => e.target.select()}
            className={cn(
              "h-14 w-full min-w-0 rounded-xl border border-border bg-surface text-center text-2xl font-semibold tabular-nums",
              "transition-colors focus:border-brand",
              invalid && "border-danger",
            )}
          />
        ))}
      </motion.div>
    </fieldset>
  );
}
