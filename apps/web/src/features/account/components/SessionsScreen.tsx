"use client";
/**
 * Signed-in devices (API §10.8, §10.9, AUTH-004). Lists active sessions, marks this one, and
 * signs out any other device. Removed rows slide out (StaggerList + AnimatePresence).
 */
import { useFormatter, useNow, useTranslations } from "next-intl";
import { FadeIn } from "@/components/motion/FadeIn";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Link } from "@/i18n/navigation";
import { useRevokeSession, useSessions } from "../hooks";

export function SessionsScreen() {
  const t = useTranslations("sessions");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 }); // relative times need a reference "now"
  const sessions = useSessions();
  const revoke = useRevokeSession();

  return (
    <FadeIn className="space-y-6">
      <header>
        <Link href="/settings/account" className="text-sm text-muted hover:text-fg">
          ← {t("back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
      </header>
      {sessions.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : sessions.isError ? (
        <p className="text-danger">{t("loadError")}</p>
      ) : (
        <StaggerList
          className="space-y-3"
          items={sessions.data.items}
          getKey={(s) => s.id}
          renderItem={(s) => (
            <Card className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{s.device_label ?? t("unknownDevice")}</span>
                  {s.is_current ? <Badge tone="brand">{t("thisDevice")}</Badge> : null}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  {t("lastUsed", { when: format.relativeTime(new Date(s.last_used_at), now) })}
                </p>
              </div>
              {s.is_current ? null : (
                <Button variant="secondary" disabled={revoke.isPending} onClick={() => revoke.mutate(s.id)}>
                  {t("signOutDevice")}
                </Button>
              )}
            </Card>
          )}
        />
      )}
    </FadeIn>
  );
}
