// Route /worker/profile/preview — thin by design: renders a screen from src/features/worker-profile (Folder Structure §9.2).
import { WorkerProfilePreviewScreen } from "@/features/worker-profile";

export default function Page() {
  return <WorkerProfilePreviewScreen />;
}
