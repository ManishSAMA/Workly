"use client";
/**
 * Find workers (/hire/workers): search by name, trade and area, narrow by distance, rating and
 * "available now", sort, and load more. The filters live in the URL, so Back returns to the same
 * list. Distances are to a point snapped to about 500 m, never the worker's home.
 * Endpoint: GET /workers
 */
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkerAvatar } from "@/components/domain/WorkerAvatar";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { api, type Row } from "@/lib/api/marketplace";
import { formatDistanceKm } from "@/lib/format/distance";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

const DEFAULTS = { q: "", trade: "", area: "", radius: "10", now: "", rating: "", sort: "distance" };
type Filters = typeof DEFAULTS;
const PAGE = 20;

/** The daily, hourly or monthly wage a worker asks for, whichever they filled in first. */
function wageOf(w: Row): [number, string] | null {
  if (w.expected_daily_paise) return [w.expected_daily_paise, "DAY"];
  if (w.expected_hourly_paise) return [w.expected_hourly_paise, "HOUR"];
  if (w.expected_monthly_paise) return [w.expected_monthly_paise, "MONTH"];
  return null;
}

export function WorkerSearchScreen() {
  const t = useTranslations("search");
  const L = useLabels();
  const params = useSearchParams();
  const [f, setF] = useState<Filters>(() => {
    const start = { ...DEFAULTS };
    for (const k of Object.keys(start) as (keyof Filters)[]) start[k] = params.get(k) ?? start[k];
    return start;
  });
  const [text, setText] = useState(f.q);
  const set = (k: keyof Filters, v: string) => setF((x) => ({ ...x, [k]: v }));

  // Search while typing, a third of a second after the last key.
  useEffect(() => {
    const id = setTimeout(() => setF((x) => (x.q === text.trim() ? x : { ...x, q: text.trim() })), 350);
    return () => clearTimeout(id);
  }, [text]);
  useEffect(() => {
    const q = new URLSearchParams(Object.entries(f).filter(([k, v]) => v !== DEFAULTS[k as keyof Filters]));
    window.history.replaceState(null, "", q.size ? `?${q}` : window.location.pathname);
  }, [f]);

  const trades = useQuery({ queryKey: ["trades"], queryFn: api.trades });
  const areas = useQuery({ queryKey: ["localities"], queryFn: api.localities });
  const home = useQuery({ queryKey: ["demand-profile"], queryFn: api.demandProfile, retry: false });
  const areaId = f.area || home.data?.locality_id || areas.data?.items[0]?.id;
  const area = areas.data?.items.find((a) => a.id === areaId);

  const list = useInfiniteQuery({
    queryKey: ["workers", f, areaId],
    enabled: Boolean(area) && !home.isPending,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api.searchWorkers({ q: f.q, trade: f.trade, lat: area!.lat, lng: area!.lng, radius_km: f.radius, available_now: f.now === "1", min_rating: f.rating, sort: f.sort, limit: PAGE, offset: pageParam }),
    getNextPageParam: (last, all) => (last.has_more ? all.length * PAGE : undefined),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const error = list.error ?? areas.error;

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <Card className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-3">
          <Input label={t("name")} type="search" value={text} placeholder={t("namePlaceholder")} onChange={(e) => setText(e.target.value)} />
        </div>
        <Select label={t("trade")} value={f.trade} onChange={(e) => set("trade", e.target.value)}
          options={[{ value: "", label: t("anyTrade") }, ...(trades.data?.items ?? []).map((x) => ({ value: x.code, label: L.label(x) }))]} />
        <Select label={t("area")} value={areaId ?? ""} onChange={(e) => set("area", e.target.value)}
          options={(areas.data?.items ?? []).map((x) => ({ value: x.id, label: L.place(x) }))} />
        <Select label={t("radius")} value={f.radius} onChange={(e) => set("radius", e.target.value)}
          options={["2", "5", "10", "25", "50"].map((km) => ({ value: km, label: t("within", { km }) }))} />
        <Select label={t("rating")} value={f.rating} onChange={(e) => set("rating", e.target.value)}
          options={[{ value: "", label: t("anyRating") }, ...["3", "4", "4.5"].map((r) => ({ value: r, label: t("atLeast", { rating: r }) }))]} />
        <Select label={t("sort")} value={f.sort} onChange={(e) => set("sort", e.target.value)}
          options={["distance", "rating", "experience"].map((s) => ({ value: s, label: t(`sorts.${s}`) }))} />
        <label className="flex min-h-touch cursor-pointer items-center gap-3 self-end rounded-control border border-border px-4 font-semibold">
          <input type="checkbox" checked={f.now === "1"} onChange={(e) => set("now", e.target.checked ? "1" : "")} className="h-5 w-5 accent-brand" />
          {t("availableNow")}
        </label>
      </Card>

      {error ? <ErrorState error={error} onRetry={() => void (areas.isError ? areas.refetch() : list.refetch())} /> : null}
      {list.isPending && !error ? (
        <div className="grid gap-3 md:grid-cols-2" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-card" />)}</div>
      ) : null}
      {list.isSuccess && items.length === 0 ? (
        <EmptyState title={t("empty")} body={t("emptyBody")} action={<Button variant="secondary" onClick={() => { setText(""); setF({ ...DEFAULTS, radius: "50" }); }}>{t("reset")}</Button>} />
      ) : null}
      <StaggerList items={items} getKey={(w) => w.user_id} className="grid gap-3 md:grid-cols-2" renderItem={(w) => <WorkerCard w={w} />} />
      {list.hasNextPage ? (
        <Button variant="secondary" block disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t("more")}</Button>
      ) : null}
    </section>
  );
}

function WorkerCard({ w }: { w: Row }) {
  const t = useTranslations("search");
  const tp = useTranslations("publicWorker");
  const tc = useTranslations("common2");
  const L = useLabels();
  const wage = wageOf(w);
  return (
    <Link href={`/hire/workers/${w.user_id}`} className="block h-full">
      <Card className="lift flex h-full gap-4">
        <WorkerAvatar name={w.display_name} url={w.photo_url} className="shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="truncate text-lg font-bold">{w.display_name}</h2>
            {w.available_now ? <Badge tone="success">{t("now")}</Badge> : null}
          </div>
          <p className="text-sm">{w.trade_label} · {tp("years", { count: w.experience_years })}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted num">
            <span className="inline-flex items-center gap-1 text-fg">
              <Icon name="star" className="h-4 w-4 fill-current text-accent" label={tc("rating")} />
              {w.review_count ? `${w.rating.toFixed(1)} (${w.review_count})` : t("new")}
            </span>
            <span>{w.locality_name}{w.distance_km != null ? ` · ${formatDistanceKm(w.distance_km)}` : ""}</span>
          </p>
          {wage ? <p className="font-bold num">{L.pay(...wage)}</p> : null}
        </div>
      </Card>
    </Link>
  );
}
