// Route /notifications — thin by design: renders a screen from src/features/notifications (Folder Structure §9.2).
import { InboxScreen } from "@/features/notifications";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("inbox");

export default function Page() {
  return <InboxScreen />;
}
