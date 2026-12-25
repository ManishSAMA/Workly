"use client";
/**
 * Verification (/settings/verification): the four checks and their status.
 * PHONE is verified by the sign-in code. IDENTITY, ADDRESS and SKILL are demo checks: the user
 * asks (with consent and an optional note), an admin approves or rejects in the queue, and
 * public profiles then show "Demo verified". No documents are uploaded in the MVP.
 * Endpoints: GET /me/verifications, POST /verification/{kind}/start
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

const TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  VERIFIED: "success", PENDING: "warning", REJECTED: "danger",
};

export function VerificationScreen() {
  const t = useTranslations("verification");
  const list = useQuery({ queryKey: ["verifications"], queryFn: api.verifications });
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <Card className="flex gap-3 border-warning/40 bg-warning/5 text-sm">
        <Icon name="shield" className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        <p className="text-pretty">{t("demoNote")}</p>
      </Card>
      {list.isPending ? (
        <div className="grid gap-3 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <StaggerList
          items={list.data?.items ?? []}
          getKey={(v) => v.kind}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(v) => <CheckCard v={v} />}
        />
      )}
    </section>
  );
}

function CheckCard({ v }: { v: Row }) {
  const t = useTranslations("verification");
  const L = useLabels();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [agree, setAgree] = useState(false);
  const start = useMutation({
    mutationFn: () => api.startVerification(v.kind, note),
    onSuccess: () => {
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["verifications"] });
    },
  });
  const canAsk = v.kind !== "PHONE" && ["NOT_STARTED", "REJECTED"].includes(v.status);

  return (
    <Card className="flex h-full flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t(v.kind)}</h2>
          <p className="mt-0.5 text-sm text-muted">{t(`${v.kind}_hint`)}</p>
        </div>
        <Badge tone={TONE[v.status] ?? "neutral"}>{L.status(v.status)}</Badge>
      </div>
      {v.decided_at && v.kind !== "PHONE" ? (
        <p className="text-xs text-muted">{t("decidedOn", { date: L.dateTime(v.decided_at) })}</p>
      ) : null}
      {start.isSuccess ? <p role="status" className="text-sm text-success">{t("sent")}</p> : null}
      {canAsk && !open ? (
        <Button variant="secondary" className="mt-auto self-start" onClick={() => setOpen(true)}>
          {t("start")}
        </Button>
      ) : null}
      {canAsk && open ? (
        <form
          className="mt-auto space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start.mutate();
          }}
        >
          <Input label={t("note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 accent-brand" />
            {t("consent")}
          </label>
          {start.isError ? <p role="alert" className="text-sm text-danger">{L.error(start.error)}</p> : null}
          <Button type="submit" disabled={!agree || start.isPending}>{t("send")}</Button>
        </form>
      ) : null}
    </Card>
  );
}
