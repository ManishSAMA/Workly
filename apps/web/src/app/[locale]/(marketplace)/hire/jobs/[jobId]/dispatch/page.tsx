// Route /hire/jobs/[jobId]/dispatch — thin by design: renders a screen from src/features/dispatch (Folder Structure §9.2).
import { DispatchScreen } from "@/features/dispatch";

export default function Page() {
  return <DispatchScreen />;
}
