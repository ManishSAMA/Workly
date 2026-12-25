// Route /admin/reports/[reportId] — thin by design: renders a screen from src/features/admin-reports (Folder Structure §9.2).
import { AdminReportDetailScreen } from "@/features/admin-reports";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminReportDetail");

export default function Page() {
  return <AdminReportDetailScreen />;
}
