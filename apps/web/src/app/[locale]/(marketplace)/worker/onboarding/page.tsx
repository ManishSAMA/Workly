// Route /worker/onboarding — thin by design: renders a screen from src/features/onboarding (Folder Structure §9.2).
import { OnboardingScreen } from "@/features/onboarding";

export default function Page() {
  return <OnboardingScreen />;
}
