"use client";
/**
 * ReasonAction: an admin write that needs a written reason (ADM-010). The button opens a
 * short inline form; the action runs only with a reason of 5 to 300 characters.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type Props = {
  label: string;
  variant?: ButtonProps["variant"];
  pending?: boolean;
  onConfirm: (reason: string) => void;
};

export function ReasonAction({ label, variant = "primary", pending, onConfirm }: Props) {
  const t = useTranslations("admin");
  const tc = useTranslations("common2");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const short = reason.trim().length < 5;

  if (!open) {
    return <Button variant={variant} onClick={() => setOpen(true)}>{label}</Button>;
  }
  return (
    <form
      className="flex w-full flex-col gap-2 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!short) onConfirm(reason.trim());
      }}
    >
      <div className="flex-1">
        <Input
          label={t("reason")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          autoFocus
          hint={short ? t("reasonShort") : undefined}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" variant={variant} disabled={short || pending}>{label}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tc("cancel")}</Button>
      </div>
    </form>
  );
}
