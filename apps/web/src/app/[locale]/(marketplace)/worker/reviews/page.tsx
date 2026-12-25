// Route /worker/reviews — thin by design: renders a screen from src/features/reviews (Folder Structure §9.2).
import { MyReviewsScreen } from "@/features/reviews";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("myReviews");

export default function Page() {
  return <MyReviewsScreen side="worker" />;
}
