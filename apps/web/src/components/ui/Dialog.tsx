"use client";
/**
 * Dialog on the native <dialog> element: the browser traps focus, closes on Escape and returns
 * focus to the button that opened it. A bottom sheet on phones, centred from 640 px up.
 * A click on the backdrop closes it. `data-lenis-prevent` keeps smooth scrolling out of it.
 */
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

type DialogProps = { open: boolean; onClose: () => void; title: string; children: ReactNode };

export function Dialog({ open, onClose, title, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const tc = useTranslations("common2");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-lenis-prevent
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="workly-dialog m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-card border border-fg bg-surface p-0 text-fg sm:m-auto sm:max-w-lg sm:rounded-card sm:shadow-hard-lg"
    >
      {open ? (
        <div className="space-y-5 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="pt-2 text-xl font-extrabold leading-tight">{title}</h2>
            <button type="button" onClick={onClose} aria-label={tc("close")}
              className="-mr-2 grid h-12 w-12 shrink-0 place-items-center rounded-control hover:bg-surface-2">
              <Icon name="close" />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
