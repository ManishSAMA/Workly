// Route /settings/sessions — thin by design: renders a screen from src/features/account (Folder Structure §9.2).
import { SessionsScreen } from "@/features/account";

export default function Page() {
  return <SessionsScreen />;
}
