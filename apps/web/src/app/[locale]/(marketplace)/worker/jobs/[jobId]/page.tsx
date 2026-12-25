// Route /worker/jobs/[jobId] — thin by design: renders a screen from src/features/job-feed (Folder Structure §9.2).
import { JobDetailScreen } from "@/features/job-feed";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("jobDetail");

export default function Page() {
  return <JobDetailScreen />;
}
