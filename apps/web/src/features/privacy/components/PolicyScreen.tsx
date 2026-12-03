/**
 * PolicyScreen: placeholder screen for /policies/[policy].
 *
 * Endpoints: /privacy/consents, /privacy/requests*, /me/deletion-requests* (backend module: privacy)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function PolicyScreen() {
  const t = await getTranslations("screens.policy");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/privacy/consents, /privacy/requests*, /me/deletion-requests*" />;
}
