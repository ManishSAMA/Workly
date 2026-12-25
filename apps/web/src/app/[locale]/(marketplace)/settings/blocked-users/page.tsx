// Route /settings/blocked-users — thin by design: renders a screen from src/features/safety (Folder Structure §9.2).
import { BlockedUsersScreen } from "@/features/safety";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("blockedUsers");

export default function Page() {
  return <BlockedUsersScreen />;
}
