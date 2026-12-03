/**
 * HireDashboardScreen: placeholder screen for /hire/dashboard.
 *
 * Endpoints: GET /jobs?mine=true, GET /jobs/{id}, close/cancel/repost (backend module: jobs)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function HireDashboardScreen() {
  const t = await getTranslations("screens.hireDashboard");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /jobs?mine=true, GET /jobs/{id}, close/cancel/repost" />;
}
