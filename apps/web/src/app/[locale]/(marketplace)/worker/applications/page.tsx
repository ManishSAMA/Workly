// Route /worker/applications — thin by design: renders a screen from src/features/applications (Folder Structure §9.2).
import { MyApplicationsScreen } from "@/features/applications";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("myApplications");

export default function Page() {
  return <MyApplicationsScreen />;
}
