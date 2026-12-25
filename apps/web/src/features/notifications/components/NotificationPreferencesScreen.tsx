"use client";
/**
 * Notification settings (/settings/notifications): switch optional groups off. Offers, live hires,
 * safety and account messages are always sent, and the screen says so.
 * Endpoints: GET/PUT /notifications/preferences
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

const KEY = ["notification-prefs"];

export function NotificationPreferencesScreen() {
  const t = useTranslations("notificationPrefs");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: KEY, queryFn: api.notificationPrefs });
  const save = useMutation({
    mutationFn: api.saveNotificationPrefs,
    onSuccess: (data) => qc.setQueryData(KEY, data),
    onError: (e) => toast(L.error(e), "error"),
  });
  return (
    <section className="max-w-2xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <QueryState query={prefs}>
        {({ groups }) => (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {Object.entries(groups).map(([g, on]) => (
              <li key={g}><Switch label={t(`groups.${g}`)} hint={t(`hints.${g}`)} checked={on} disabled={save.isPending} onChange={(v) => save.mutate({ [g]: v })} /></li>
            ))}
          </ul>
        )}
      </QueryState>
      <p className="flex gap-3 text-sm text-muted"><Icon name="lock" className="h-5 w-5 shrink-0" /> {t("always")}</p>
    </section>
  );
}
