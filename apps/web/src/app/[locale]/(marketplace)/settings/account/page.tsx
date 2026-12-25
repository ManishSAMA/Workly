// Route /settings/account — thin by design: renders a screen from src/features/account (Folder Structure §9.2).
import { AccountSettingsScreen } from "@/features/account";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("accountSettings");

export default function Page() {
  return <AccountSettingsScreen />;
}
