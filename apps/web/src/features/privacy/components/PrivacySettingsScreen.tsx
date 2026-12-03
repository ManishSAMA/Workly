/**
 * PrivacySettingsScreen: placeholder screen for /settings/privacy.
 *
 * Endpoints: /privacy/consents, /privacy/requests*, /me/deletion-requests* (backend module: privacy)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function PrivacySettingsScreen() {
  const t = await getTranslations("screens.privacySettings");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/privacy/consents, /privacy/requests*, /me/deletion-requests*" />;
}
