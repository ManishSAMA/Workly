// Route /admin/analytics — thin by design: renders a screen from src/features/admin-metrics (Folder Structure §9.2).
import { AdminAnalyticsScreen } from "@/features/admin-metrics";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminAnalytics");

export default function Page() {
  return <AdminAnalyticsScreen />;
}
