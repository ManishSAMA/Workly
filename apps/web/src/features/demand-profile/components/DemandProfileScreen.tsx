/**
 * DemandProfileScreen: placeholder screen for /hire/profile.
 *
 * Endpoints: GET/PUT /demand/profile (backend module: demand)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function DemandProfileScreen() {
  const t = await getTranslations("screens.demandProfile");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET/PUT /demand/profile" />;
}
