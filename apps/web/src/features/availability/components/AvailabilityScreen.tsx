/**
 * AvailabilityScreen: placeholder screen for /worker/availability.
 *
 * Endpoints: PUT /worker/availability, /worker/unavailable-ranges (backend module: workers)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AvailabilityScreen() {
  const t = await getTranslations("screens.availability");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="PUT /worker/availability, /worker/unavailable-ranges" />;
}
