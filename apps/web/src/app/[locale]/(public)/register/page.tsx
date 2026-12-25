// Route /register — thin by design: renders a screen from src/features/auth (Folder Structure §9.2).
import { RegisterScreen } from "@/features/auth";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("register");

export default function Page() {
  return <RegisterScreen />;
}
