// Route /admin/roles — thin by design: renders a screen from src/features/admin-roles (Folder Structure §9.2).
import { AdminRolesScreen } from "@/features/admin-roles";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminRoles");

export default function Page() {
  return <AdminRolesScreen />;
}
