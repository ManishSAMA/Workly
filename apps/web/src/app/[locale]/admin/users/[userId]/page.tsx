// Route /admin/users/[userId] — thin by design: renders a screen from src/features/admin-users (Folder Structure §9.2).
import { AdminUserDetailScreen } from "@/features/admin-users";

export default function Page() {
  return <AdminUserDetailScreen />;
}
