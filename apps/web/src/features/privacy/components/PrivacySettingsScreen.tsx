"use client";
/**
 * Privacy (/settings/privacy): download your data, optional consents, and delete the account
 * (with a waiting period in which it can be stopped).
 * Endpoints: GET /privacy/export, GET/POST /privacy/consents, POST/DELETE /me/deletion-request, GET /me
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api/marketplace";
import { sessionStore } from "@/lib/auth/session-store";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

/** Hand a JSON file to the browser's download manager. */
function saveJson(data: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PrivacySettingsScreen() {
  const t = useTranslations("privacySettings");
  const L = useLabels();
  const toast = useToast();
  const onError = (e: unknown) => toast(L.error(e), "error");
  const exporting = useMutation({
    mutationFn: api.exportData,
    onSuccess: (data) => { saveJson(data, "workly-my-data.json"); toast(t("exported")); },
    onError,
  });
  return (
    <section className="max-w-2xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">{t("sharedTitle")}</h2>
        <ul className="space-y-2">
          {(["phone", "location", "address"] as const).map((k) => <li key={k} className="flex gap-3"><Icon name="lock" className="mt-0.5 h-5 w-5 shrink-0" /> {t(`shared.${k}`)}</li>)}
        </ul>
        <p className="flex flex-wrap gap-4 font-bold">
          <Link href="/policies/privacy" className="underline">{t("readPrivacy")}</Link>
          <Link href="/policies/terms" className="underline">{t("readTerms")}</Link>
        </p>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">{t("exportTitle")}</h2>
        <p className="text-muted">{t("exportBody")}</p>
        <Button variant="secondary" disabled={exporting.isPending} onClick={() => exporting.mutate()}><Icon name="download" /> {exporting.isPending ? t("exporting") : t("export")}</Button>
      </Card>
      <DeleteAccount />
    </section>
  );
}

function DeleteAccount() {
  const t = useTranslations("privacySettings");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const onError = (e: unknown) => toast(L.error(e), "error");
  const setStatus = (status: "ACTIVE" | "PENDING_DELETION") => {
    const s = sessionStore.get();
    if (s) sessionStore.update({ user: { ...s.user, status } });
    void qc.invalidateQueries(); // the profile is paused and open jobs are cancelled too
  };
  const ask = useMutation({ mutationFn: api.requestDeletion, onSuccess: () => { toast(t("deletionAsked")); setStatus("PENDING_DELETION"); }, onError });
  const stop = useMutation({ mutationFn: api.cancelDeletion, onSuccess: () => { toast(t("deletionStopped")); setStatus("ACTIVE"); }, onError });
  return (
    <Card className="space-y-3 border-danger">
      <h2 className="text-lg font-bold">{t("deleteTitle")}</h2>
      <QueryState query={me}>
        {(u) => u.deletion_scheduled_for ? (
          <>
            <p className="font-semibold">{t("deletionOn", { date: L.dateTime(u.deletion_scheduled_for) })}</p>
            <Button disabled={stop.isPending} onClick={() => stop.mutate()}>{t("keep")}</Button>
          </>
        ) : (
          <>
            <p className="text-muted">{t("deleteBody")}</p>
            <ConfirmButton variant="danger" title={t("deleteAsk")} body={t("deleteAskBody")} confirmLabel={t("delete")} onConfirm={() => ask.mutateAsync()}>{t("delete")}</ConfirmButton>
          </>
        )}
      </QueryState>
    </Card>
  );
}
