// Route /hire/jobs/new — thin by design: renders a screen from src/features/job-post (Folder Structure §9.2).
import { JobPostScreen } from "@/features/job-post";

export default function Page() {
  return <JobPostScreen />;
}
