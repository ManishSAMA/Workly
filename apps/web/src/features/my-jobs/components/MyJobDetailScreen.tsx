/**
 * MyJobDetailScreen: placeholder screen for /hire/jobs/[jobId].
 *
 * Endpoints: GET /jobs?mine=true, GET /jobs/{id}, close/cancel/repost (backend module: jobs)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function MyJobDetailScreen() {
  const t = await getTranslations("screens.myJobDetail");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /jobs?mine=true, GET /jobs/{id}, close/cancel/repost" />;
}
