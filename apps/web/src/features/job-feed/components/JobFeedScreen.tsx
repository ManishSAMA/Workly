"use client";
/**
 * Job feed (/worker/jobs): open project and employment jobs in the worker's trades, nearest
 * first, with one-tap Apply. Instant jobs do not appear here: they arrive as offers.
 * Endpoints: GET /jobs?view=feed, POST /positions/{id}/applications
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDistanceKm } from "@/lib/format/distance";
import { formatPaise } from "@/lib/format/money";
import { api, errorText } from "@/lib/api/marketplace";
import { humanize } from "@/lib/utils";

export function JobFeedScreen() {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const feed = useQuery({ queryKey: ["job-feed"], queryFn: api.jobFeed });
  const apply = useMutation({
    mutationFn: api.apply,
    onSuccess: () => {
      setNote("Applied. The hirer will see your application ranked by match score.");
      qc.invalidateQueries({ queryKey: ["job-feed"] });
    },
    onError: (e) => setNote(errorText(e)),
  });
  const items = feed.data?.items ?? [];
  return (
    <section className="space-y-6">
      <ScreenHeader title="Find jobs" description="Open jobs near you in your trades, nearest first." />
      {note ? <p role="status" className="text-sm text-muted">{note}</p> : null}
      {feed.isSuccess && items.length === 0 ? (
        <EmptyState title="No jobs nearby right now" body="Publish your profile and check again later." />
      ) : (
        <StaggerList
          items={items}
          getKey={(j) => j.position_id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(j) => (
            <Card className="flex h-full flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{j.title}</h3>
                <Badge tone="brand">{j.demand_type === "PROJECT" ? "Project" : "Job"}</Badge>
              </div>
              <p className="text-sm text-muted">
                {j.locality_name} · {formatDistanceKm(Number(j.distance_km))} · {j.openings - j.filled_count} opening(s)
              </p>
              <p className="text-lg font-bold">
                {formatPaise(j.pay_paise)} <span className="text-sm font-normal text-muted">/ {String(j.pay_unit).toLowerCase()}</span>
              </p>
              <div className="mt-auto">
                {j.my_application_status ? (
                  <Badge tone="success">Applied · {humanize(j.my_application_status).toLowerCase()}</Badge>
                ) : (
                  <Button onClick={() => apply.mutate(j.position_id)} disabled={apply.isPending}>
                    Apply
                  </Button>
                )}
              </div>
            </Card>
          )}
        />
      )}
    </section>
  );
}
