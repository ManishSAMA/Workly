// Route /settings/privacy — thin by design: renders a screen from src/features/privacy (Folder Structure §9.2).
import { PrivacySettingsScreen } from "@/features/privacy";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("privacySettings");

export default function Page() {
  return <PrivacySettingsScreen />;
}
