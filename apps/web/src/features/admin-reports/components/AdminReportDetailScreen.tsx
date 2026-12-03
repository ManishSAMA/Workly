/**
 * AdminReportDetailScreen: placeholder screen for /admin/reports/[reportId].
 *
 * Endpoints: /admin/reports/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminReportDetailScreen() {
  const t = await getTranslations("screens.adminReportDetail");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/reports/*" />;
}
