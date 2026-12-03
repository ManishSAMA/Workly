/**
 * AdminAnalyticsScreen: placeholder screen for /admin/analytics.
 *
 * Endpoints: /admin/metrics/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminAnalyticsScreen() {
  const t = await getTranslations("screens.adminAnalytics");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/metrics/*" />;
}
