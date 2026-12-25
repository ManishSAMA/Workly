// Route /settings/verification — thin by design: renders a screen from src/features/verification (Folder Structure §9.2).
import { VerificationScreen } from "@/features/verification";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("verification");

export default function Page() {
  return <VerificationScreen />;
}
