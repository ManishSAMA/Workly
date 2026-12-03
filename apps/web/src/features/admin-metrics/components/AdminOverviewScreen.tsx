/**
 * AdminOverviewScreen: placeholder screen for /admin.
 *
 * Endpoints: /admin/metrics/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminOverviewScreen() {
  const t = await getTranslations("screens.adminOverview");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/metrics/*" />;
}
