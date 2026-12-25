// Route /hire/profile — thin by design: renders a screen from src/features/demand-profile (Folder Structure §9.2).
import { DemandProfileScreen } from "@/features/demand-profile";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("demandProfile");

export default function Page() {
  return <DemandProfileScreen />;
}
