// Route /notifications — thin by design: renders a screen from src/features/notifications (Folder Structure §9.2).
import { InboxScreen } from "@/features/notifications";

export default function Page() {
  return <InboxScreen />;
}
