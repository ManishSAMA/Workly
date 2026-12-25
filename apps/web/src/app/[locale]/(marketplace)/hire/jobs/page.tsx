// Route /hire/jobs — thin by design: renders a screen from src/features/my-jobs (Folder Structure §9.2).
import { MyJobsScreen } from "@/features/my-jobs";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("myJobs");

export default function Page() {
  return <MyJobsScreen />;
}
