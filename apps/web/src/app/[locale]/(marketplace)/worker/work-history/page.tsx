// Route /worker/work-history — thin by design: renders a screen from src/features/work-history (Folder Structure §9.2).
import { WorkHistoryScreen } from "@/features/work-history";

export default function Page() {
  return <WorkHistoryScreen />;
}
