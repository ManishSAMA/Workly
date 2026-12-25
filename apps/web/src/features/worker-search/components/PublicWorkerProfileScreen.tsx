"use client";
/** A worker's profile as a hirer sees it (/hire/workers/[workerId]), with Offer a job, Report and Block. */
import { useParams } from "next/navigation";
import { SafetyActions } from "@/features/safety";
import { useRouter } from "@/i18n/navigation";
import { OfferToWorker } from "./OfferToWorker";
import { WorkerProfileView } from "./WorkerProfileView";

export function PublicWorkerProfileScreen() {
  const { workerId } = useParams<{ workerId: string }>();
  const router = useRouter();
  return (
    <WorkerProfileView
      userId={workerId}
      actions={(p) => (
        <div className="flex flex-wrap items-center gap-2">
          <OfferToWorker worker={p} />
          <SafetyActions target={{ type: "USER", id: workerId }} person={{ id: workerId, name: p.display_name }} onBlocked={() => router.push("/hire/workers")} />
        </div>
      )}
    />
  );
}
