// Route /hire/workers/[workerId] — thin by design: renders a screen from src/features/worker-search (Folder Structure §9.2).
import { PublicWorkerProfileScreen } from "@/features/worker-search";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("publicWorker");

export default function Page() {
  return <PublicWorkerProfileScreen />;
}
