// Route /settings — thin by design: renders a screen from src/features/account (Folder Structure §9.2).
import { SettingsScreen } from "@/features/account";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("settings");

export default function Page() {
  return <SettingsScreen />;
}
