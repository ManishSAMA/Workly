// Route /hire/workers — thin by design: renders a screen from src/features/worker-search (Folder Structure §9.2).
import { WorkerSearchScreen } from "@/features/worker-search";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("workerSearch");

export default function Page() {
  return <WorkerSearchScreen />;
}
