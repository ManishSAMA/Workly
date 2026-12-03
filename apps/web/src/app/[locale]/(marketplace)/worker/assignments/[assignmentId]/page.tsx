// Route /worker/assignments/[assignmentId] — thin by design: renders a screen from src/features/assignments (Folder Structure §9.2).
import { AssignmentDetailScreen } from "@/features/assignments";

export default function Page() {
  return <AssignmentDetailScreen />;
}
