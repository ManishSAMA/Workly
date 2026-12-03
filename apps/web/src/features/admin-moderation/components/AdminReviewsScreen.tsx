/**
 * AdminReviewsScreen: placeholder screen for /admin/reviews.
 *
 * Endpoints: /admin/reviews/*, /admin/review-responses/* (backend module: admin)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function AdminReviewsScreen() {
  const t = await getTranslations("screens.adminReviews");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="/admin/reviews/*, /admin/review-responses/*" />;
}
