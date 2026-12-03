/**
 * OnboardingScreen: placeholder screen for /worker/onboarding.
 *
 * Endpoints: PUT /worker/profile (draft saved at every step) (backend module: workers)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function OnboardingScreen() {
  const t = await getTranslations("screens.onboarding");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="PUT /worker/profile (draft saved at every step)" />;
}
