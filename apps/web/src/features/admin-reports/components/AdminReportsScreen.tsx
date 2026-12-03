/**
 * AdminReportsScreen: placeholder screen for /admin/reports.
 *
 * Endpoints: /admin/reports/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminReportsScreen() {
  const t = await getTranslations("screens.adminReports");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/reports/*" />;
}
