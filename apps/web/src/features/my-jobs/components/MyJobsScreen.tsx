/**
 * MyJobsScreen: placeholder screen for /hire/jobs.
 *
 * Endpoints: GET /jobs?mine=true, GET /jobs/{id}, close/cancel/repost (backend module: jobs)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function MyJobsScreen() {
  const t = await getTranslations("screens.myJobs");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /jobs?mine=true, GET /jobs/{id}, close/cancel/repost" />;
}
