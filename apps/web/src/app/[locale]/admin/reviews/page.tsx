// Route /admin/reviews — thin by design: renders a screen from src/features/admin-moderation (Folder Structure §9.2).
import { AdminReviewsScreen } from "@/features/admin-moderation";

export default function Page() {
  return <AdminReviewsScreen />;
}
