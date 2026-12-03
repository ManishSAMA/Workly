/**
 * PublicWorkerProfileScreen: placeholder screen for /hire/workers/[workerId].
 *
 * Endpoints: GET /workers/search, GET /workers/{user_id} (backend module: matching)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function PublicWorkerProfileScreen() {
  const t = await getTranslations("screens.publicWorker");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /workers/search, GET /workers/{user_id}" />;
}
