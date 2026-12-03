/**
 * AdminVerificationScreen: placeholder screen for /admin/verification.
 *
 * Endpoints: /admin/verification-records/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminVerificationScreen() {
  const t = await getTranslations("screens.adminVerification");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/verification-records/*" />;
}
