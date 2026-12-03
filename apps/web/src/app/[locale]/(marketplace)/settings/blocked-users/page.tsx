// Route /settings/blocked-users — thin by design: renders a screen from src/features/safety (Folder Structure §9.2).
import { BlockedUsersScreen } from "@/features/safety";

export default function Page() {
  return <BlockedUsersScreen />;
}
