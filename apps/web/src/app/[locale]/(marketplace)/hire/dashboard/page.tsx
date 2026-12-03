// Route /hire/dashboard — thin by design: renders a screen from src/features/my-jobs (Folder Structure §9.2).
import { HireDashboardScreen } from "@/features/my-jobs";

export default function Page() {
  return <HireDashboardScreen />;
}
