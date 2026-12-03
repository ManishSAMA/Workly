// Route /worker/applications — thin by design: renders a screen from src/features/applications (Folder Structure §9.2).
import { MyApplicationsScreen } from "@/features/applications";

export default function Page() {
  return <MyApplicationsScreen />;
}
