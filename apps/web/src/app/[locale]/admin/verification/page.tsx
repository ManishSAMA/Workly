// Route /admin/verification — thin by design: renders a screen from src/features/admin-verification (Folder Structure §9.2).
import { AdminVerificationScreen } from "@/features/admin-verification";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("adminVerification");

export default function Page() {
  return <AdminVerificationScreen />;
}
