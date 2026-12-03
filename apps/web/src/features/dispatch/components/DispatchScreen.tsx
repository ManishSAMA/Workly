/**
 * Instant dispatch "radar" (/hire/jobs/[jobId]/dispatch, SAD §12.10, ADR-018).
 * Endpoint (when built): GET /jobs/{id}/dispatch, polled every 5 s while ACTIVE (API §27).
 * Preview: rings are always active until the endpoint exists.
 */
import { getTranslations } from "next-intl/server";
import { FadeIn } from "@/components/motion/FadeIn";
import { RadarRings } from "@/components/motion/RadarRings";

export async function DispatchScreen() {
  const t = await getTranslations("dispatch");
  return (
    <div className="flex flex-col items-center gap-10 py-6 text-center">
      <FadeIn>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mx-auto mt-2 max-w-md text-muted">{t("subtitle")}</p>
      </FadeIn>
      <RadarRings active label={t("waiting")} />
      <p className="pt-6 text-xs text-muted">{t("sampleNote")}</p>
    </div>
  );
}
