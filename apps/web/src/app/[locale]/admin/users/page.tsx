// Route /admin/users — thin by design: renders a screen from src/features/admin-users (Folder Structure §9.2).
import { AdminUsersScreen } from "@/features/admin-users";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminUsers");

export default function Page() {
  return <AdminUsersScreen />;
}
