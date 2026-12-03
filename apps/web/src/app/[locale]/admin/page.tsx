// Route /admin — thin by design: renders a screen from src/features/admin-metrics (Folder Structure §9.2).
import { AdminOverviewScreen } from "@/features/admin-metrics";

export default function Page() {
  return <AdminOverviewScreen />;
}
