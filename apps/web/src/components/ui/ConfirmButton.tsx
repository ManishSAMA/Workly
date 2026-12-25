"use client";
/**
 * ConfirmButton: a button for something that cannot be undone. It opens a dialog that says what
 * will happen, and only the second button does it. The dialog closes when `onConfirm` resolves.
 */
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "./Button";
import { Dialog } from "./Dialog";

type Props = Omit<ButtonProps, "onClick"> & {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  /** May return a promise; a rejected one leaves the dialog open (the caller shows the error). */
  onConfirm: () => Promise<unknown> | void;
};

export function ConfirmButton({ title, body, confirmLabel, onConfirm, children, ...button }: Props) {
  const tc = useTranslations("common2");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      // The mutation's onError already told the user.
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button type="button" {...button} onClick={() => setOpen(true)}>{children}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        {body ? <div className="text-muted text-pretty">{body}</div> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tc("goBack")}</Button>
          <Button type="button" variant="danger" disabled={busy} onClick={run}>{confirmLabel}</Button>
        </div>
      </Dialog>
    </>
  );
}
