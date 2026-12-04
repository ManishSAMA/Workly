"use client";
/**
 * Inbox (/notifications): in-app notifications, newest first; opening the screen marks all read.
 * Endpoints: GET /notifications, POST /notifications/read-all
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { api, type Row } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";

const HIRER_KINDS = new Set(["OFFER_ACCEPTED", "DISPATCH_FALLBACK", "APPLICATION_RECEIVED"]);

/** Where a notification leads. The assignment screen works under either side's path. */
function linkFor(n: Row): string | null {
  const side = HIRER_KINDS.has(n.kind) ? "hire" : "worker";
  if (n.data.assignment_id) return `/${side}/assignments/${n.data.assignment_id}`;
  if (n.kind === "OFFER_RECEIVED" || n.kind === "OFFER_FILLED") return "/worker/dashboard";
  if (n.data.job_id && side === "hire") return `/hire/jobs/${n.data.job_id}`;
  return null;
}

export function InboxScreen() {
  const t = useTranslations("inbox");
  const L = useLabels();
  const list = useQuery({ queryKey: ["notifications"], queryFn: api.notifications, refetchInterval: 15000 });
  const readAll = useMutation({ mutationFn: api.readAll });
  const hasUnread = (list.data?.items ?? []).some((n) => !n.read_at);
  useEffect(() => {
    if (hasUnread) readAll.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasUnread]);
  const items = list.data?.items ?? [];
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      {list.isSuccess && items.length === 0 ? (
        <EmptyState icon="bell" title={t("emptyTitle")} body={t("emptyBody")} />
      ) : (
        <StaggerList
          items={items}
          getKey={(n) => n.id}
          className="space-y-2"
          renderItem={(n) => {
            const href = linkFor(n);
            const body = (
              <Card className={`flex items-start gap-3 py-4 ${href ? "transition-colors duration-200 hover:border-brand/40 hover:bg-surface-2" : ""}`}>
                <span
                  className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`}
                  aria-label={n.read_at ? undefined : t("new")}
                  role={n.read_at ? undefined : "img"}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold">{n.title}</p>
                    <time dateTime={n.created_at} title={L.dateTime(n.created_at)} className="shrink-0 text-xs text-muted">
                      {L.ago(n.created_at)}
                    </time>
                  </div>
                  {n.body ? <p className="mt-0.5 text-sm text-muted">{n.body}</p> : null}
                </div>
              </Card>
            );
            return href ? <Link href={href}>{body}</Link> : body;
          }}
        />
      )}
    </section>
  );
}
