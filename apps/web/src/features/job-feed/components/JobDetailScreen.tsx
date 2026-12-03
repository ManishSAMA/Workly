/**
 * JobDetailScreen: placeholder screen for /worker/jobs/[jobId].
 *
 * Endpoints: GET /jobs (worker feed), GET /jobs/{id} (backend module: jobs)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function JobDetailScreen() {
  const t = await getTranslations("screens.jobDetail");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /jobs (worker feed), GET /jobs/{id}" />;
}
