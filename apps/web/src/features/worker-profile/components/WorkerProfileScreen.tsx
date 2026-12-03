/**
 * WorkerProfileScreen: placeholder screen for /worker/profile.
 *
 * Endpoints: GET/PUT /worker/profile, POST /worker/profile/publish (backend module: workers)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function WorkerProfileScreen() {
  const t = await getTranslations("screens.workerProfile");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET/PUT /worker/profile, POST /worker/profile/publish" />;
}
