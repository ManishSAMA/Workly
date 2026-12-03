// Route /hire/jobs/[jobId] — thin by design: renders a screen from src/features/my-jobs (Folder Structure §9.2).
import { MyJobDetailScreen } from "@/features/my-jobs";

export default function Page() {
  return <MyJobDetailScreen />;
}
