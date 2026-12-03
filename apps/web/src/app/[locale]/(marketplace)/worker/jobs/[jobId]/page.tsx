// Route /worker/jobs/[jobId] — thin by design: renders a screen from src/features/job-feed (Folder Structure §9.2).
import { JobDetailScreen } from "@/features/job-feed";

export default function Page() {
  return <JobDetailScreen />;
}
