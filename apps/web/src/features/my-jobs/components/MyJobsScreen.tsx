"use client";
/**
 * The hirer's jobs (/hire/jobs, also the hire dashboard), newest first, with status.
 * Endpoint: GET /jobs?view=mine
 */
import { useQuery } from "@tanstack/react-query";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatPaise } from "@/lib/format/money";
import { api } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { humanize } from "@/lib/utils";

const TONE: Record<string, "success" | "warning" | "brand" | "neutral" | "danger"> = {
  OPEN: "brand", PARTIALLY_FILLED: "warning", FILLED: "success", COMPLETED: "success", CANCELLED: "danger", DRAFT: "neutral",
};

export function MyJobsScreen({ title = "My jobs" }: { title?: string }) {
  const jobs = useQuery({ queryKey: ["my-jobs"], queryFn: api.myJobs });
  const items = jobs.data?.items ?? [];
  const post = <Link href="/hire/jobs/new"><Button>Post a job</Button></Link>;
  return (
    <section className="space-y-6">
      <ScreenHeader title={title} description="Your jobs and who you hired." action={post} />
      {jobs.isSuccess && items.length === 0 ? (
        <EmptyState title="No jobs yet" body="Post your first job. Instant jobs reach the 5 best workers nearby at once." action={post} />
      ) : (
        <StaggerList
          items={items}
          getKey={(j) => j.id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(j) => (
            <Link href={`/hire/jobs/${j.id}`}>
              <Card className="flex h-full flex-col gap-2 transition-shadow hover:shadow-lift">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{j.title}</h3>
                  <Badge tone={TONE[j.status] ?? "neutral"}>{humanize(j.status)}</Badge>
                </div>
                <p className="text-sm text-muted">{humanize(j.demand_type)} · {j.locality_name}</p>
                {j.positions?.[0] ? (
                  <p className="text-sm">
                    {j.positions[0].trade_label} · {j.positions[0].filled_count}/{j.positions[0].openings} hired ·{" "}
                    {formatPaise(j.positions[0].pay_paise)} / {String(j.positions[0].pay_unit).toLowerCase()}
                  </p>
                ) : null}
              </Card>
            </Link>
          )}
        />
      )}
    </section>
  );
}
