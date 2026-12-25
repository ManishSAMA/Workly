// Route /worker/work-history — thin by design: renders a screen from src/features/work-history (Folder Structure §9.2).
import { WorkHistoryScreen } from "@/features/work-history";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("workHistory");

export default function Page() {
  return <WorkHistoryScreen />;
}
