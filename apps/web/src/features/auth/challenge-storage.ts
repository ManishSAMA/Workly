/**
 * Hands the pending OTP challenge from /sign-in to /verify-otp.
 *
 * sessionStorage (per tab, cleared when the tab closes) keeps the challenge across a reload of
 * the verify page. It holds the phone number and the challenge id, never a token.
 */
import type { OtpChallengeOut } from "./api";

const KEY = "workly.otpChallenge";

export type PendingChallenge = {
  challengeId: string;
  phone: string; // E.164
  devCode: string | null;
  expiresAt: number; // epoch ms
  resendAt: number; // epoch ms
};

export function saveChallenge(phone: string, out: OtpChallengeOut): PendingChallenge {
  const now = Date.now();
  const pending: PendingChallenge = {
    challengeId: out.challenge_id,
    phone,
    devCode: out.dev_code,
    expiresAt: now + out.expires_in_seconds * 1000,
    resendAt: now + out.resend_after_seconds * 1000,
  };
  sessionStorage.setItem(KEY, JSON.stringify(pending));
  return pending;
}

export function loadChallenge(): PendingChallenge | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PendingChallenge) : null;
  } catch {
    return null;
  }
}

export function clearChallenge() {
  sessionStorage.removeItem(KEY);
}
