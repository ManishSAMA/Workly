// Route /admin — thin by design: renders a screen from src/features/admin-metrics (Folder Structure §9.2).
import { AdminOverviewScreen } from "@/features/admin-metrics";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminOverview");

export default function Page() {
  return <AdminOverviewScreen />;
}
