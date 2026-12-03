// Route /settings — thin by design: renders a screen from src/features/account (Folder Structure §9.2).
import { SettingsScreen } from "@/features/account";

export default function Page() {
  return <SettingsScreen />;
}
