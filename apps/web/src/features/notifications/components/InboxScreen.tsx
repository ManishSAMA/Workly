"use client";
/**
 * Inbox (/notifications): newest first, older ones on demand. Opening the screen marks all as
 * read, but the dots stay for this visit, so the user can see what was new.
 * Endpoints: GET /notifications?before=, POST /notifications/read-all
 */
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { roleFromPath } from "@/components/layout/nav-items";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { cn } from "@/lib/utils";
import { Link } from "@/i18n/navigation";
import { linkFor } from "../links";

export function InboxScreen() {
  const t = useTranslations("inbox");
  const qc = useQueryClient();
  const side = roleFromPath("");
  const list = useInfiniteQuery({
    queryKey: ["notifications"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.notifications(pageParam),
    getNextPageParam: (last) => (last.has_more ? (last.items.at(-1)?.created_at as string | undefined) : undefined),
    refetchInterval: 30_000,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const fresh = useRef(new Set<string>());
  for (const n of items) if (!n.read_at) fresh.current.add(n.id);

  const { mutate: readAll } = useMutation({ mutationFn: api.readAll, onSuccess: () => qc.setQueryData(["unread"], { count: 0 }) });
  const newest = items.find((n) => !n.read_at)?.id;
  useEffect(() => { if (newest) readAll(); }, [newest, readAll]);

  return (
    <section className="max-w-3xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")}
        action={<Link href="/settings/notifications" aria-label={t("settings")} className={buttonStyles("ghost", "px-3")}><Icon name="settings" /></Link>} />
      <QueryState query={list}>
        {() => items.length === 0 ? <EmptyState icon="bell" title={t("emptyTitle")} body={t("emptyBody")} /> : (
          <>
            <StaggerList items={items} getKey={(n) => n.id} className="space-y-2" renderItem={(n) => <Item n={n} href={linkFor(n, side)} isNew={fresh.current.has(n.id)} />} />
            {list.hasNextPage ? <Button variant="secondary" block disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t("older")}</Button> : null}
          </>
        )}
      </QueryState>
    </section>
  );
}

function Item({ n, href, isNew }: { n: Row; href: string | null; isNew: boolean }) {
  const t = useTranslations("inbox");
  const L = useLabels();
  // The API writes titles in English; a Hindi reader gets the Hindi line for the kind, and the details below it.
  const title = L.locale === "hi" && t.has(`kinds.${n.kind}`) ? t(`kinds.${n.kind}`) : n.title;
  const body = L.locale === "hi" && title !== n.title ? [n.title, n.body].filter(Boolean).join(" · ") : n.body;
  const card = (
    <Card className={cn("flex items-start gap-3 py-4", isNew && "border-fg", href && "transition-colors duration-200 hover:border-fg hover:bg-surface-2")}>
      <span className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", isNew ? "bg-accent ring-1 ring-fg" : "bg-transparent")} role={isNew ? "img" : undefined} aria-label={isNew ? t("new") : undefined} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-bold">{title}</p>
          <time dateTime={n.created_at} title={L.dateTime(n.created_at)} className="shrink-0 text-xs text-muted">{L.ago(n.created_at)}</time>
        </div>
        {body ? <p className="mt-0.5 text-sm text-muted">{body}</p> : null}
      </div>
      {href ? <Icon name="chevronRight" className="mt-0.5 h-5 w-5 shrink-0 text-muted" /> : null}
    </Card>
  );
  return href ? <Link href={href} className="block">{card}</Link> : card;
}
