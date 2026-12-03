// Route /sign-in — thin by design: renders a screen from src/features/auth (Folder Structure §9.2).
import { Suspense } from "react";
import { SignInScreen } from "@/features/auth";

export default function Page() {
  // Suspense: the screen reads ?next= with useSearchParams (required by Next for static pages).
  return (
    <Suspense>
      <SignInScreen />
    </Suspense>
  );
}
