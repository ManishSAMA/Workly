/**
 * NotificationPreferencesScreen: placeholder screen for /settings/notifications.
 *
 * Endpoints: GET /notifications, GET /notifications/unread-count, /me/notification-preferences (backend module: notifications)
 * Replace the EmptyState with the real screen when the endpoints exist.
 */
import { getTranslations } from "next-intl/server";
import { PlaceholderScreen } from "@/components/layout/PlaceholderScreen";

export async function NotificationPreferencesScreen() {
  const t = await getTranslations("screens.notificationPrefs");
  return <PlaceholderScreen title={t("title")} description={t("description")} endpoints="GET /notifications, GET /notifications/unread-count, /me/notification-preferences" />;
}
