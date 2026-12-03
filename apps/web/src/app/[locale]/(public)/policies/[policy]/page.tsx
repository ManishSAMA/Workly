// Route /policies/[policy] — thin by design: renders a screen from src/features/privacy (Folder Structure §9.2).
import { PolicyScreen } from "@/features/privacy";

export default function Page() {
  return <PolicyScreen />;
}
