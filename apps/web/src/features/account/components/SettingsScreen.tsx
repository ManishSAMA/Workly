/**
 * SettingsScreen: placeholder screen for /settings.
 *
 * Endpoints: GET/PATCH /me, /me/capabilities/*, /me/sessions/*, /me/deactivation (backend module: identity)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function SettingsScreen() {
  const t = await getTranslations("screens.settings");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET/PATCH /me, /me/capabilities/*, /me/sessions/*, /me/deactivation" />;
}
