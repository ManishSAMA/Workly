// Route /worker/reviews — thin by design: renders a screen from src/features/reviews (Folder Structure §9.2).
import { MyReviewsScreen } from "@/features/reviews";

export default function Page() {
  return <MyReviewsScreen />;
}
