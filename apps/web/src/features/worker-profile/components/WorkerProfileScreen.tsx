"use client";
/**
 * My profile (/worker/profile): the way to photos, hours, past jobs and reviews, whether hirers can
 * see the profile, and the profile form. The exact point on the map is never shown to anyone:
 * hirers see one snapped to about 500 m.
 * Endpoints: GET/PUT /worker/profile, POST /worker/profile/publish|pause
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { WithWorkerProfile } from "@/components/domain/WithWorkerProfile";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";
import { AboutFields, AreaFields, TradeFields, useProfileForm } from "./ProfileFields";

const LINKS: { href: string; key: string; icon: IconName }[] = [
  { href: "/worker/profile/preview", key: "preview", icon: "eye" },
  { href: "/worker/portfolio", key: "portfolio", icon: "camera" },
  { href: "/worker/availability", key: "availability", icon: "calendar" },
  { href: "/worker/work-history", key: "history", icon: "briefcase" },
  { href: "/worker/reviews", key: "reviews", icon: "star" },
  { href: "/settings/verification", key: "verification", icon: "shield" },
];

export function WorkerProfileScreen() {
  const t = useTranslations("workerProfile");
  return (
    <section className="max-w-3xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <WithWorkerProfile>
        {(p) => (
          <>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="lift flex h-full min-h-24 flex-col justify-between gap-2 rounded-card border border-border bg-surface p-4 font-bold">
                    <Icon name={l.icon} className="h-6 w-6" /> {t(`links.${l.key}`)}
                  </Link>
                </li>
              ))}
            </ul>
            <Visibility p={p} />
            <EditForm p={p} />
          </>
        )}
      </WithWorkerProfile>
    </section>
  );
}

/** Published or not, and the button that changes it. */
function Visibility({ p }: { p: Row }) {
  const t = useTranslations("workerProfile");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const live = p.publication_state === "PUBLISHED";
  const publish = useMutation({
    mutationFn: (on: boolean) => api.publishProfile(on),
    onSuccess: (data, on) => { qc.setQueryData(["worker-profile"], data); toast(on ? t("nowPublished") : t("nowPaused")); },
    onError: (e) => toast(L.error(e), "error"),
  });
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <Badge tone={live ? "success" : "warning"}>{L.status(p.publication_state)}</Badge>
        <p className="text-sm text-muted">{live ? t("publishedHint") : t("hiddenHint")}</p>
      </div>
      {p.publication_state === "SUSPENDED" ? null : (
        <Button variant={live ? "secondary" : "primary"} disabled={publish.isPending} onClick={() => publish.mutate(!live)}>{live ? t("pause") : t("publish")}</Button>
      )}
    </Card>
  );
}

function EditForm({ p }: { p: Row }) {
  const t = useTranslations("workerProfile");
  const tc = useTranslations("common2");
  const L = useLabels();
  const toast = useToast();
  const form = useProfileForm(p);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.save.mutate(undefined, { onSuccess: () => toast(tc("saved")), onError: (err) => toast(L.error(err), "error") });
      }}
    >
      <Card className="space-y-4"><h2 className="text-lg font-bold">{t("sections.about")}</h2><AboutFields form={form} photoUrl={p.photo_url} /></Card>
      <Card className="space-y-4"><h2 className="text-lg font-bold">{t("sections.trade")}</h2><TradeFields form={form} /></Card>
      <Card className="space-y-4"><h2 className="text-lg font-bold">{t("sections.area")}</h2><AreaFields form={form} /></Card>
      <Button type="submit" className="w-full sm:w-auto" disabled={form.save.isPending}>{form.save.isPending ? tc("saving") : t("save")}</Button>
    </form>
  );
}
