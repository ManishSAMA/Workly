// Route /admin/reports — thin by design: renders a screen from src/features/admin-reports (Folder Structure §9.2).
import { AdminReportsScreen } from "@/features/admin-reports";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminReports");

export default function Page() {
  return <AdminReportsScreen />;
}
