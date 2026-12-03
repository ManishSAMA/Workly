/**
 * AdminJobDetailScreen: placeholder screen for /admin/jobs/[jobId].
 *
 * Endpoints: /admin/jobs*, /admin/job-media/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminJobDetailScreen() {
  const t = await getTranslations("screens.adminJobDetail");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/jobs*, /admin/job-media/*" />;
}
