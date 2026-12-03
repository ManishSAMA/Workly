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
import { formatDateTime } from "@/lib/format/dates";
import { api, type Row } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";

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
      <ScreenHeader title="Inbox" description="Offers, hires and reviews." />
      {list.isSuccess && items.length === 0 ? (
        <EmptyState title="No notifications yet" />
      ) : (
        <StaggerList
          items={items}
          getKey={(n) => n.id}
          className="space-y-2"
          renderItem={(n) => {
            const href = linkFor(n);
            const body = (
              <Card className={`flex flex-col gap-1 ${n.read_at ? "" : "border-brand"}`}>
                <p className="font-semibold">{n.title}</p>
                {n.body ? <p className="text-sm text-muted">{n.body}</p> : null}
                <p className="text-xs text-muted">{formatDateTime(n.created_at)}</p>
              </Card>
            );
            return href ? <Link href={href}>{body}</Link> : body;
          }}
        />
      )}
    </section>
  );
}
