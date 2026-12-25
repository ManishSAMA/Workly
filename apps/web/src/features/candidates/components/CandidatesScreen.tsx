"use client";
/** Applicants of one job on their own page (/hire/jobs/[jobId]/candidates). Endpoint: GET /jobs/{id} + ApplicationsPanel */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { QueryState } from "@/components/ui/QueryState";
import { api } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { ApplicationsPanel } from "./ApplicationsPanel";

export function CandidatesScreen() {
  const { jobId } = useParams<{ jobId: string }>();
  const t = useTranslations("candidates");
  const job = useQuery({ queryKey: ["job", jobId], queryFn: () => api.job(jobId) });
  return (
    <QueryState query={job}>
      {(j) => (
        <section className="max-w-3xl space-y-6">
          <ScreenHeader title={t("title")} description={<Link href={`/hire/jobs/${jobId}`} className="font-bold underline">{j.title}</Link>} />
          <ApplicationsPanel jobId={jobId} canHire={["OPEN", "PARTIALLY_FILLED"].includes(j.status)} />
        </section>
      )}
    </QueryState>
  );
}
