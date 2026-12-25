// Route /worker/availability — thin by design: renders a screen from src/features/availability (Folder Structure §9.2).
import { AvailabilityScreen } from "@/features/availability";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("availability");

export default function Page() {
  return <AvailabilityScreen />;
}
