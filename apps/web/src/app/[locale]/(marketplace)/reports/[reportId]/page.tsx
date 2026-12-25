// Route /reports/[reportId] — thin by design: renders a screen from src/features/safety (Folder Structure §9.2).
import { ReportDetailScreen } from "@/features/safety";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("reportDetail");

export default function Page() {
  return <ReportDetailScreen />;
}
