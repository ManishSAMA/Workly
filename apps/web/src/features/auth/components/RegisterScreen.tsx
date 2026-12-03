/**
 * RegisterScreen: placeholder screen for /register.
 *
 * Endpoints: POST /auth/otp/request, POST /auth/otp/verify, POST /auth/refresh, POST /auth/sign-out (backend module: identity)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function RegisterScreen() {
  const t = await getTranslations("screens.register");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="POST /auth/otp/request, POST /auth/otp/verify, POST /auth/refresh, POST /auth/sign-out" />;
}
