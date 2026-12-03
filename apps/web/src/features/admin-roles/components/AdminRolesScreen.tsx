/**
 * AdminRolesScreen: placeholder screen for /admin/roles.
 *
 * Endpoints: /admin/roles/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminRolesScreen() {
  const t = await getTranslations("screens.adminRoles");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/roles/*" />;
}
