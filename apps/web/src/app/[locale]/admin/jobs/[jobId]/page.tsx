// Route /admin/jobs/[jobId] — thin by design: renders a screen from src/features/admin-jobs (Folder Structure §9.2).
import { AdminJobDetailScreen } from "@/features/admin-jobs";

export default function Page() {
  return <AdminJobDetailScreen />;
}
