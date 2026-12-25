// Route /settings/notifications — thin by design: renders a screen from src/features/notifications (Folder Structure §9.2).
import { NotificationPreferencesScreen } from "@/features/notifications";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("notificationPrefs");

export default function Page() {
  return <NotificationPreferencesScreen />;
}
