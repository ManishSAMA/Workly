// Route /settings/privacy — thin by design: renders a screen from src/features/privacy (Folder Structure §9.2).
import { PrivacySettingsScreen } from "@/features/privacy";

export default function Page() {
  return <PrivacySettingsScreen />;
}
