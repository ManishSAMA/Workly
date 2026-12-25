// Route /worker/dashboard — thin by design: renders a screen from src/features/worker-profile (Folder Structure §9.2).
import { WorkerDashboardScreen } from "@/features/worker-profile";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("workerDashboard");

export default function Page() {
  return <WorkerDashboardScreen />;
}
