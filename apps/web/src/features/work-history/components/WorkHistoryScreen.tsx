/**
 * WorkHistoryScreen: placeholder screen for /worker/work-history.
 *
 * Endpoints: /worker/work-history* (backend module: workers)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function WorkHistoryScreen() {
  const t = await getTranslations("screens.workHistory");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/worker/work-history*" />;
}
