// Route /worker/profile/preview — thin by design: renders a screen from src/features/worker-profile (Folder Structure §9.2).
import { WorkerProfilePreviewScreen } from "@/features/worker-profile";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("workerProfilePreview");

export default function Page() {
  return <WorkerProfilePreviewScreen />;
}
