"use client";
/**
 * SafetyActions: "Report a problem" and "Block", side by side, wherever a user meets another
 * person (profile, job, hire). Blocking is silent and works in both directions.
 * Endpoints: POST /reports, POST /blocks
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Dialog } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { REPORT_CATEGORIES, type ReportTarget } from "../schema";

type Props = {
  target: { type: ReportTarget; id: string };
  /** Leave out where blocking makes no sense (a review, for example). */
  person?: { id: string; name: string };
  onBlocked?: () => void;
};

export function SafetyActions({ target, person, onBlocked }: Props) {
  const t = useTranslations("safety");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const block = useMutation({
    mutationFn: () => api.block(person!.id),
    onSuccess: () => {
      toast(t("blocked", { name: person!.name }));
      void qc.invalidateQueries(); // their jobs, offers and profile disappear everywhere
      onBlocked?.();
    },
    onError: (e) => toast(L.error(e), "error"),
  });
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="ghost" onClick={() => setOpen(true)}><Icon name="flag" /> {t("report")}</Button>
      {person ? (
        <ConfirmButton
          variant="ghost"
          title={t("blockTitle", { name: person.name })}
          body={t("blockBody")}
          confirmLabel={t("block")}
          onConfirm={() => block.mutateAsync()}
        >
          <Icon name="ban" /> {t("block")}
        </ConfirmButton>
      ) : null}
      <Dialog open={open} onClose={() => setOpen(false)} title={t("reportTitle")}>
        <ReportForm target={target} onDone={() => setOpen(false)} />
      </Dialog>
    </div>
  );
}

function ReportForm({ target, onDone }: { target: Props["target"]; onDone: () => void }) {
  const t = useTranslations("safety");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const send = useMutation({
    mutationFn: () => api.createReport({ target_type: target.type, target_id: target.id, category, description: description.trim() }),
    onSuccess: () => {
      toast(t("reportSent"));
      void qc.invalidateQueries({ queryKey: ["reports"] });
      onDone();
    },
  });
  const ready = category !== "" && description.trim().length >= 10;
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) send.mutate(); }}>
      <p className="text-sm text-muted">{t("reportHint")}</p>
      <Select
        label={t("what")}
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        options={[{ value: "", label: t("choose") }, ...REPORT_CATEGORIES.map((c) => ({ value: c, label: t(`categories.${c}`) }))]}
      />
      <Textarea label={t("describe")} hint={t("describeHint")} value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
      {category === "UNSAFE_CONDITIONS" || category === "HARASSMENT" ? (
        <p className="rounded-control border border-warning p-3 text-sm font-bold">{t("emergency")}</p>
      ) : null}
      {send.isError ? <p role="alert" className="text-sm text-danger">{L.error(send.error)}</p> : null}
      <Button type="submit" block disabled={!ready || send.isPending}>{t("send")}</Button>
    </form>
  );
}
