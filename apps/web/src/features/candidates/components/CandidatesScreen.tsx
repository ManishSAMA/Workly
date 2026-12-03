/**
 * CandidatesScreen: placeholder screen for /hire/jobs/[jobId]/candidates.
 *
 * Endpoints: GET /jobs/{id}/applications, shortlist / reject / select (backend module: hiring)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function CandidatesScreen() {
  const t = await getTranslations("screens.candidates");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /jobs/{id}/applications, shortlist / reject / select" />;
}
