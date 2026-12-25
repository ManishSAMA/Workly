// Route /admin/reviews — thin by design: renders a screen from src/features/admin-moderation (Folder Structure §9.2).
import { AdminReviewsScreen } from "@/features/admin-moderation";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminReviews");

export default function Page() {
  return <AdminReviewsScreen />;
}
