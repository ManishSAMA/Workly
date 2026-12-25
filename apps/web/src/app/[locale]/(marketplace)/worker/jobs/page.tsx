// Route /worker/jobs — thin by design: renders a screen from src/features/job-feed (Folder Structure §9.2).
import { JobFeedScreen } from "@/features/job-feed";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("jobFeed");

export default function Page() {
  return <JobFeedScreen />;
}
