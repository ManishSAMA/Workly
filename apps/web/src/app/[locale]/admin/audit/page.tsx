// Route /admin/audit — thin by design: renders a screen from src/features/admin-audit (Folder Structure §9.2).
import { AdminAuditScreen } from "@/features/admin-audit";

export default function Page() {
  return <AdminAuditScreen />;
}
