/**
 * PortfolioScreen: placeholder screen for /worker/portfolio.
 *
 * Endpoints: /worker/portfolio* (backend module: workers)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function PortfolioScreen() {
  const t = await getTranslations("screens.portfolio");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/worker/portfolio*" />;
}
