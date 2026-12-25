// Route /admin/users/[userId] — thin by design: renders a screen from src/features/admin-users (Folder Structure §9.2).
import { AdminUserDetailScreen } from "@/features/admin-users";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminUserDetail");

export default function Page() {
  return <AdminUserDetailScreen />;
}
