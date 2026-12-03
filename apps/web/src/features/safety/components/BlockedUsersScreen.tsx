/**
 * BlockedUsersScreen: placeholder screen for /settings/blocked-users.
 *
 * Endpoints: /blocks*, /reports* (backend module: safety)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function BlockedUsersScreen() {
  const t = await getTranslations("screens.blockedUsers");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/blocks*, /reports*" />;
}
