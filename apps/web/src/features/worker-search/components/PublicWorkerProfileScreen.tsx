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

export function PublicWorkerProfileScreen() {
  const { workerId } = useParams<{ workerId: string }>();
  const w = useQuery({ queryKey: ["worker", workerId], queryFn: () => apiFetch<Row>(`/workers/${workerId}`) });
  const reviews = useQuery({ queryKey: ["reviews", workerId], queryFn: () => apiFetch<Row>(`/users/${workerId}/reviews`) });
  const p = w.data;
  if (!p) return null;
  return (
    <section className="space-y-6">
      <ScreenHeader
        title={p.display_name}
        description={`${p.locality?.name_en ?? ""} · ★ ${p.reputation.smoothed_score.toFixed(2)} (${p.reputation.review_count} reviews)`}
        action={p.available_now ? <Badge tone="success">Available now</Badge> : null}
      />
      <FadeIn delay={0.04}>
        <Card className="space-y-2">
          {p.bio ? <p>{p.bio}</p> : null}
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
        {(reviews.data?.items ?? [])
          .filter((r: Row) => r.direction === "DEMAND_REVIEWS_WORKER")
          .map((r: Row) => (
            <Card key={r.id}>
              <p className="font-semibold">{"★".repeat(r.overall_score)} <span className="text-sm font-normal text-muted">{r.reviewer_name}</span></p>
              {r.comment ? <p className="text-sm">{r.comment}</p> : null}
            </Card>
          ))}
      </section>
    </section>
  );
}
