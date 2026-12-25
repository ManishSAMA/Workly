// Route /reports — thin by design: renders a screen from src/features/safety (Folder Structure §9.2).
import { MyReportsScreen } from "@/features/safety";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("myReports");

export default function Page() {
  return <MyReportsScreen />;
}
