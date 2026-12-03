/**
 * VerificationScreen: placeholder screen for /settings/verification.
 *
 * Endpoints: GET /me/verifications, POST /verification/{kind}/start (backend module: verification)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function VerificationScreen() {
  const t = await getTranslations("screens.verification");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /me/verifications, POST /verification/{kind}/start" />;
}
