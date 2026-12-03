/**
 * AdminSystemScreen: placeholder screen for /admin/system.
 *
 * Endpoints: /admin/system/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminSystemScreen() {
  const t = await getTranslations("screens.adminSystem");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/system/*" />;
}
