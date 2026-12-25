// Route /admin/system — thin by design: renders a screen from src/features/admin-system (Folder Structure §9.2).
import { AdminSystemScreen } from "@/features/admin-system";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminSystem");

export default function Page() {
  return <AdminSystemScreen />;
}
