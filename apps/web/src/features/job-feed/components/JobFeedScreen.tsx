/**
 * JobFeedScreen: placeholder screen for /worker/jobs.
 *
 * Endpoints: GET /jobs (worker feed), GET /jobs/{id} (backend module: jobs)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function JobFeedScreen() {
  const t = await getTranslations("screens.jobFeed");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /jobs (worker feed), GET /jobs/{id}" />;
}
