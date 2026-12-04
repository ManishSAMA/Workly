"use client";
/**
 * Verify OTP (API §10.2, AUTH-001/003/009).
 *
 * Reads the pending challenge saved by SignInScreen, takes the 6-digit code, signs in and
 * routes to the right home (features/auth/redirect.ts). In demo mode the server echoes the
 * code and this screen shows it in a clearly labelled "Demo code" banner (SAD §18.11).
 *
 * Errors: OTP_INVALID (wrong, expired or used code: one message for all, on purpose),
 * ACCOUNT_SUSPENDED, RATE_LIMITED. A resend is allowed after the server's cooldown.
 */
import { AnimatePresence, m } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CheckmarkDraw } from "@/components/motion/CheckmarkDraw";
import { FadeIn } from "@/components/motion/FadeIn";
import { duration, ease } from "@/components/motion/tokens";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/errors";
import { sessionStore } from "@/lib/auth/session-store";
import { requestOtp, verifyOtp } from "../api";
import { clearChallenge, loadChallenge, saveChallenge, type PendingChallenge } from "../challenge-storage";
import { homeFor } from "../redirect";
import { OtpInput } from "./OtpInput";

export function VerifyOtpScreen() {
  const t = useTranslations("verifyOtp");
  const locale = useLocale();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [challenge, setChallenge] = useState<PendingChallenge | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [shake, setShake] = useState(0);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // sessionStorage exists only in the browser, so read it after mount.
  useEffect(() => setChallenge(loadChallenge()), []);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  async function submit(value: string) {
    if (!challenge || pending || value.length !== 6) return;
    setPending(true);
    setError(undefined);
    try {
      const body = await verifyOtp(challenge.challengeId, value, challenge.phone, locale);
      sessionStore.signIn(body);
      clearChallenge();
      setDone(true);
      // Let the checkmark draw before leaving.
      setTimeout(() => router.replace(homeFor(body.user, next)), 650);
    } catch (err) {
      setCode("");
      setShake((n) => n + 1);
      if (err instanceof ApiError && err.code === "ACCOUNT_SUSPENDED") setError(t("suspended"));
      else if (err instanceof ApiError && err.code === "RATE_LIMITED") setError(t("rateLimited"));
      else if (err instanceof ApiError && err.code === "OTP_INVALID") setError(t("invalid"));
      else setError(t("genericError"));
    } finally {
      setPending(false);
    }
  }

  async function resend() {
    if (!challenge) return;
    setError(undefined);
    try {
      setChallenge(saveChallenge(challenge.phone, await requestOtp(challenge.phone, locale)));
      setCode("");
    } catch (err) {
      setError(err instanceof ApiError && err.code === "RATE_LIMITED" ? t("rateLimited") : t("genericError"));
    }
  }

  if (challenge === undefined) return null; // first client render
  if (challenge === null) {
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted">{t("noChallenge")}</p>
        <Link href="/sign-in" className="mt-6 inline-block font-bold underline decoration-2 underline-offset-4">
          {t("backToSignIn")}
        </Link>
      </Shell>
    );
  }

  const resendIn = Math.max(0, Math.ceil((challenge.resendAt - now) / 1000));
  const expired = challenge.expiresAt <= now;
  const masked = `${challenge.phone.slice(0, 3)} ••••• ${challenge.phone.slice(-5)}`;

  return (
    <Shell>
      <AnimatePresence mode="wait">
        {done ? (
          <m.div
            key="done"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center py-8 text-center"
          >
            <CheckmarkDraw size={64} label={t("success")} />
            <p className="mt-4 text-lg font-semibold">{t("success")}</p>
          </m.div>
        ) : (
          <m.div key="form" exit={{ opacity: 0 }} transition={{ duration: duration.fast }}>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{t("title")}</h1>
            <p className="mt-1 text-sm text-muted">{t("subtitle", { phone: masked })}</p>

            {challenge.devCode ? (
              <m.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: duration.base, ease: ease.standard }}
                className="mt-5 flex items-center justify-between rounded-control border border-dashed border-warning/50 bg-warning/10 px-4 py-3"
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-warning">{t("demoCode")}</span>
                <button
                  type="button"
                  onClick={() => {
                    setCode(challenge.devCode ?? "");
                    void submit(challenge.devCode ?? "");
                  }}
                  className="font-mono text-lg font-bold tracking-[0.3em] text-fg"
                  aria-label={t("useDemoCode")}
                >
                  {challenge.devCode}
                </button>
              </m.div>
            ) : null}

            <form
              className="mt-6 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(code);
              }}
            >
              <OtpInput
                label={t("codeLabel")}
                value={code}
                onChange={setCode}
                onComplete={(v) => void submit(v)}
                invalid={Boolean(error)}
                shakeKey={shake}
                disabled={pending || expired}
              />
              <AnimatePresence>
                {error || expired ? (
                  <m.p
                    role="alert"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="text-sm text-danger"
                  >
                    {expired ? t("expired") : error}
                  </m.p>
                ) : null}
              </AnimatePresence>
              <Button type="submit" block disabled={pending || expired || code.length !== 6}>
                {pending ? t("verifying") : t("submit")}
              </Button>
            </form>

            <div className="mt-5 flex items-center justify-between text-sm">
              <Link href="/sign-in" className="text-muted hover:text-fg">
                {t("changeNumber")}
              </Link>
              <button
                type="button"
                onClick={() => void resend()}
                disabled={resendIn > 0}
                className="font-bold underline decoration-2 underline-offset-4 disabled:no-underline disabled:font-normal disabled:text-muted"
              >
                {resendIn > 0 ? t("resendIn", { seconds: resendIn }) : t("resend")}
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md items-center px-4 py-12">
      <FadeIn className="w-full">
        <Card className="rounded-hero p-6 sm:p-8">{children}</Card>
      </FadeIn>
    </div>
  );
}
