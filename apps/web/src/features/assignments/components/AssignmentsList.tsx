"use client";
/** Assignments where the caller is the worker (`role="WORKER"`) or the hirer (`role="DEMAND"`). */
import { useQuery } from "@tanstack/react-query";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { humanize } from "@/lib/utils";

export function AssignmentsList({ role }: { role: "WORKER" | "DEMAND" }) {
  const list = useQuery({ queryKey: ["assignments"], queryFn: api.assignments });
  const items = (list.data?.items ?? []).filter((a) => a.my_role === role);
  const base = role === "WORKER" ? "/worker/assignments" : "/hire/assignments";
  return (
    <section className="space-y-6">
      <ScreenHeader title={role === "WORKER" ? "My work" : "Hired workers"} description="Live and finished work." />
      {list.isSuccess && items.length === 0 ? (
        <EmptyState title="Nothing here yet" body={role === "WORKER" ? "Accept an offer or get selected to see work here." : "Hire a worker to see them here."} />
      ) : (
        <StaggerList
          items={items}
          getKey={(a) => a.id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(a) => (
            <Link href={`${base}/${a.id}`}>
              <Card className="flex flex-col gap-1 transition-shadow hover:shadow-lift">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{a.title}</h3>
                  <Badge tone={a.status === "COMPLETED" ? "success" : a.status === "CANCELLED" ? "danger" : "brand"}>{humanize(a.status)}</Badge>
                </div>
                <p className="text-sm text-muted">
                  {role === "WORKER" ? `Hirer: ${a.hirer_name ?? "—"}` : `Worker: ${a.worker_name ?? "—"}`} · {a.locality_name}
                </p>
              </Card>
            </Link>
          )}
        />
      )}
    </section>
  );
}
