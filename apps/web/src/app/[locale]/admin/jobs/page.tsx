// Route /admin/jobs — thin by design: renders a screen from src/features/admin-jobs (Folder Structure §9.2).
import { AdminJobsScreen } from "@/features/admin-jobs";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminJobs");

export default function Page() {
  return <AdminJobsScreen />;
}
