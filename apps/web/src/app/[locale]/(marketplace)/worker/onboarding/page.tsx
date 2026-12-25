// Route /worker/onboarding — thin by design: renders a screen from src/features/onboarding (Folder Structure §9.2).
import { OnboardingScreen } from "@/features/onboarding";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("onboarding");

export default function Page() {
  return <OnboardingScreen />;
}
