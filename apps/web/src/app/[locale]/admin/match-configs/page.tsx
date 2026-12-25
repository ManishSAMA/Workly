// Route /admin/match-configs — thin by design: renders a screen from src/features/admin-match-configs (Folder Structure §9.2).
import { AdminMatchConfigsScreen } from "@/features/admin-match-configs";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminMatchConfigs");

export default function Page() {
  return <AdminMatchConfigsScreen />;
}
