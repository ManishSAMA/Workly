/**
 * AdminAuditScreen: placeholder screen for /admin/audit.
 *
 * Endpoints: /admin/audit-logs (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminAuditScreen() {
  const t = await getTranslations("screens.adminAudit");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/audit-logs" />;
}
