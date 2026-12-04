/**
 * One job in a list (worker feed, my jobs). Shows pay with its unit (spec §11.7) and a
 * distance band, never the exact address (API-D14).
 */
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { formatDistanceKm } from "@/lib/format/distance";
import { formatPaise } from "@/lib/format/money";

export type JobCardData = {
  id: string;
  title: string;
  trade: string;
  locality: string;
  payPaise: number;
  unit: string; // already in the reader's language
  distanceKm: number;
};

export function JobCard({ job }: { job: JobCardData }) {
  return (
    <Card className="flex h-full flex-col gap-3 transition-colors duration-200 hover:border-fg">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-bold leading-snug">{job.title}</h3>
        <Badge tone="brand">{job.trade}</Badge>
      </div>
      <p className="text-sm text-muted">
        {job.locality} · {formatDistanceKm(job.distanceKm)}
      </p>
      <p className="mt-auto text-xl font-extrabold tabular-nums">
        {formatPaise(job.payPaise)} <span className="text-sm font-normal text-muted">/ {job.unit}</span>
      </p>
    </Card>
  );
}
