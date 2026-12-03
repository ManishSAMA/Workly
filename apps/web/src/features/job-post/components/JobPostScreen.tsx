/**
 * JobPostScreen: placeholder screen for /hire/jobs/new.
 *
 * Endpoints: POST /jobs, PATCH /jobs/{id}, POST /jobs/{id}/publish (backend module: jobs)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function JobPostScreen() {
  const t = await getTranslations("screens.jobPost");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="POST /jobs, PATCH /jobs/{id}, POST /jobs/{id}/publish" />;
}
