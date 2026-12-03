/**
 * OfferDetailScreen: placeholder screen for /worker/offers/[offerId].
 *
 * Endpoints: GET /offers/{id}, POST /offers/{id}/accept|decline (backend module: hiring)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function OfferDetailScreen() {
  const t = await getTranslations("screens.offerDetail");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /offers/{id}, POST /offers/{id}/accept|decline" />;
}
