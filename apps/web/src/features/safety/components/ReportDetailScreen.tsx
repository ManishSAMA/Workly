/**
 * ReportDetailScreen: placeholder screen for /reports/[reportId].
 *
 * Endpoints: /blocks*, /reports* (backend module: safety)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function ReportDetailScreen() {
  const t = await getTranslations("screens.reportDetail");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/blocks*, /reports*" />;
}
