// Route /verify-otp — thin by design: renders a screen from src/features/auth (Folder Structure §9.2).
import { Suspense } from "react";
import { VerifyOtpScreen } from "@/features/auth";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("verifyOtp");

export default function Page() {
  // Suspense: the screen reads ?next= with useSearchParams (required by Next for static pages).
  return (
    <Suspense>
      <VerifyOtpScreen />
    </Suspense>
  );
}
