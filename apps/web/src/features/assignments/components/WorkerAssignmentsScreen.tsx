/**
 * WorkerAssignmentsScreen: placeholder screen for /worker/assignments.
 *
 * Endpoints: GET /assignments, GET /assignments/{id} and its actions (backend module: hiring)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function WorkerAssignmentsScreen() {
  const t = await getTranslations("screens.workerAssignments");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /assignments, GET /assignments/{id} and its actions" />;
}
