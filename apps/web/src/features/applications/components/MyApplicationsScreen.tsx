/**
 * MyApplicationsScreen: placeholder screen for /worker/applications.
 *
 * Endpoints: POST /positions/{id}/applications, GET /applications (backend module: hiring)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function MyApplicationsScreen() {
  const t = await getTranslations("screens.myApplications");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="POST /positions/{id}/applications, GET /applications" />;
}
