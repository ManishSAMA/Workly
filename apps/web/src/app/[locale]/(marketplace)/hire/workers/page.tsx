// Route /hire/workers — thin by design: renders a screen from src/features/worker-search (Folder Structure §9.2).
import { WorkerSearchScreen } from "@/features/worker-search";

export default function Page() {
  return <WorkerSearchScreen />;
}
