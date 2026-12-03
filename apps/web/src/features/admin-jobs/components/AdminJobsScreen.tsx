/**
 * AdminJobsScreen: placeholder screen for /admin/jobs.
 *
 * Endpoints: /admin/jobs*, /admin/job-media/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminJobsScreen() {
  const t = await getTranslations("screens.adminJobs");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/jobs*, /admin/job-media/*" />;
}
