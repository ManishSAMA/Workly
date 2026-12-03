/**
 * MyReviewsScreen: placeholder screen for /worker/reviews.
 *
 * Endpoints: POST /assignments/{id}/review, POST /reviews/{id}/response, GET /users/{id}/reviews (backend module: reviews)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function MyReviewsScreen() {
  const t = await getTranslations("screens.myReviews");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="POST /assignments/{id}/review, POST /reviews/{id}/response, GET /users/{id}/reviews" />;
}
