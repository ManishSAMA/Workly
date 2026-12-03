/**
 * AdminMatchConfigsScreen: placeholder screen for /admin/match-configs.
 *
 * Endpoints: /admin/match-configs/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminMatchConfigsScreen() {
  const t = await getTranslations("screens.adminMatchConfigs");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/match-configs/*" />;
}
