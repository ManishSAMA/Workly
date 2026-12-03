/**
 * WorkerSearchScreen: placeholder screen for /hire/workers.
 *
 * Endpoints: GET /workers/search, GET /workers/{user_id} (backend module: matching)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function WorkerSearchScreen() {
  const t = await getTranslations("screens.workerSearch");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /workers/search, GET /workers/{user_id}" />;
}
