"use client";
/**
 * A worker's public profile (/hire/workers/[workerId]): trades, skills, rating, portfolio and
 * reviews. No phone number and no exact location (only the locality).
 * Endpoints: GET /workers/{user_id}, GET /users/{user_id}/reviews
 */
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { apiFetch } from "@/lib/api/client";
import type { Row } from "@/lib/api/marketplace";
import { Icon } from "@/components/ui/Icon";

export function PublicWorkerProfileScreen() {
  const { workerId } = useParams<{ workerId: string }>();
  const w = useQuery({ queryKey: ["worker", workerId], queryFn: () => apiFetch<Row>(`/workers/${workerId}`) });
  const reviews = useQuery({ queryKey: ["reviews", workerId], queryFn: () => apiFetch<Row>(`/users/${workerId}/reviews`) });
  const p = w.data;
  if (w.isError) return <p role="alert" className="text-danger">This profile is not available.</p>;
  if (!p) return null;
  const workerReviews = (reviews.data?.items ?? []).filter((r: Row) => r.direction === "DEMAND_REVIEWS_WORKER");
  return (
    <section className="space-y-6">
      <ScreenHeader
        title={p.display_name}
        description={`${p.locality?.name_en ?? ""} · Rating ${Number(p.reputation.smoothed_score).toFixed(1)} of 5 (${p.reputation.review_count} reviews)`}
        action={p.available_now ? <Badge tone="success">Available now</Badge> : null}
      />
      <FadeIn delay={0.04}>
        <Card className="space-y-3">
          <div className="flex items-center gap-4">
            {p.photo_url ? (
              // Signed URL that expires: next/image caching does not fit.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photo_url} alt="" className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-soft text-xl font-bold text-brand" aria-hidden="true">
                {String(p.display_name).split(" ").map((x: string) => x[0]).slice(0, 2).join("")}
              </span>
            )}
            {p.bio ? <p className="max-w-prose text-pretty">{p.bio}</p> : null}
          </div>
          {p.trades.map((t: Row) => (
            <p key={t.trade_code}>
              <span className="font-semibold">{t.label_en}</span> · {t.experience_years} years
            </p>
          ))}
          <div className="flex flex-wrap gap-2">
            {p.skills.map((s: Row) => <Badge key={s.code} tone="brand">{s.label_en}</Badge>)}
          </div>
        </Card>
      </FadeIn>
      {p.portfolio.length ? (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.portfolio.map((i: Row) => <img key={i.id} src={i.url} alt={i.caption ?? ""} className="aspect-square rounded-card object-cover" />)}
        </div>
      ) : null}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Reviews</h2>
        {reviews.isSuccess && workerReviews.length === 0 ? <p className="text-sm text-muted">No reviews yet. New workers start at a rating of 4.0.</p> : null}
        {workerReviews.map((r: Row) => (
            <Card key={r.id}>
              <p className="flex items-center gap-2 font-semibold">
                <span className="flex text-warning" role="img" aria-label={`${r.overall_score} of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Icon key={i} name="star" className={`h-4 w-4 ${i < r.overall_score ? "fill-current" : "text-border"}`} />
                  ))}
                </span>
                <span className="text-sm font-normal text-muted">{r.reviewer_name}</span>
              </p>
              {r.comment ? <p className="text-sm">{r.comment}</p> : null}
            </Card>
          ))}
      </section>
    </section>
  );
}
