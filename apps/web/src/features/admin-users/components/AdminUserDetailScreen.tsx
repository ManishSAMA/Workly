/**
 * AdminUserDetailScreen: placeholder screen for /admin/users/[userId].
 *
 * Endpoints: /admin/users* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminUserDetailScreen() {
  const t = await getTranslations("screens.adminUserDetail");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/users*" />;
}
