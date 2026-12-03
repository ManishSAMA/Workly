// Route /hire/workers/[workerId] — thin by design: renders a screen from src/features/worker-search (Folder Structure §9.2).
import { PublicWorkerProfileScreen } from "@/features/worker-search";

export default function Page() {
  return <PublicWorkerProfileScreen />;
}
