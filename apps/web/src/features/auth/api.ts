/**
 * Backend calls for the auth feature (FS-D10). Backend module: identity (API §10.1, §10.2).
 * Field names match the API exactly (snake_case), so these types can later be replaced by the
 * generated ones in lib/api/schema.d.ts.
 */
import { apiFetch } from "@/lib/api/client";
import type { SignInOut } from "@/lib/auth/session-store";

/** Response of POST /auth/otp/request (202). */
export type OtpChallengeOut = {
  challenge_id: string;
  expires_in_seconds: number;
  resend_after_seconds: number;
  dev_code: string | null; // only when the server runs with OTP_MOCK_ECHO=true (demo)
};

/** POST /auth/otp/request: texts a sign-in code (rate limited, API §7). */
export function requestOtp(phoneE164: string, locale: string): Promise<OtpChallengeOut> {
  return apiFetch<OtpChallengeOut>("/auth/otp/request", {
    method: "POST",
    body: { phone: phoneE164, purpose: "SIGN_IN" },
    locale,
  });
}

/**
 * POST /auth/otp/verify: exchanges the code for a session. The server sets the refresh and
 * CSRF cookies; the access token in the body is kept in memory only.
 * `phone` is required for sign-in [IMPL-01, see apps/api identity README].
 */
export function verifyOtp(challengeId: string, code: string, phoneE164: string, locale: string): Promise<SignInOut> {
  return apiFetch<SignInOut>("/auth/otp/verify", {
    method: "POST",
    body: { challenge_id: challengeId, code, phone: phoneE164 },
    locale,
  });
}
