// Route /reports/[reportId] — thin by design: renders a screen from src/features/safety (Folder Structure §9.2).
import { ReportDetailScreen } from "@/features/safety";

export default function Page() {
  return <ReportDetailScreen />;
}
