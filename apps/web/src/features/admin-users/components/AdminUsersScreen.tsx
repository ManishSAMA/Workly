/**
 * AdminUsersScreen: placeholder screen for /admin/users.
 *
 * Endpoints: /admin/users* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminUsersScreen() {
  const t = await getTranslations("screens.adminUsers");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/users*" />;
}
