"use client";
/**
 * Sign-in: phone number -> OTP request (API §10.1, AUTH-001).
 *
 * Validates the number on the client for fast feedback, calls POST /auth/otp/request, saves
 * the challenge for the next screen and goes to /verify-otp (keeping any ?next= path).
 * Someone already signed in is sent straight to their home screen.
 */
import { AnimatePresence, m } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { FadeIn } from "@/components/motion/FadeIn";
import { duration, ease } from "@/components/motion/tokens";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/SessionProvider";
import { env } from "@/lib/env";
import { requestOtp } from "../api";
import { saveChallenge } from "../challenge-storage";
import { homeFor, safeNext } from "../redirect";
import { phoneSchema } from "../schema";

export function SignInScreen() {
  const t = useTranslations("signIn");
  const locale = useLocale();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [pending, setPending] = useState(false);
  const next = safeNext(useSearchParams().get("next"));
  const { status, session } = useSession();

  useEffect(() => {
    if (status === "signed-in" && session) router.replace(homeFor(session.user, next));
  }, [status, session, router, next]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setNotice(undefined);
    const parsed = phoneSchema.safeParse({ phone });
    if (!parsed.success) {
      setError(t("phoneError"));
      return;
    }
    setError(undefined);
    setPending(true);
    try {
      const phoneE164 = `+91${parsed.data.phone}`;
      saveChallenge(phoneE164, await requestOtp(phoneE164, locale));
      router.push(next ? `/verify-otp?next=${encodeURIComponent(next)}` : "/verify-otp");
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_FAILED") setError(t("phoneError"));
      else if (err instanceof ApiError && err.code === "RATE_LIMITED")
        setNotice(t("rateLimited", { seconds: Number(err.retryAfter ?? 60) }));
      else setNotice(t("genericError"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md items-center px-4 py-12">
      <FadeIn className="w-full">
        <Card className="rounded-hero p-6 sm:p-8">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <Input
              label={t("phoneLabel")}
              hint={t("phoneHint")}
              error={error}
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
            />
            <Button type="submit" block disabled={pending}>
              {t("submit")}
            </Button>
          </form>
          <AnimatePresence>
            {notice ? (
              <m.p
                role="status"
                className="mt-4 rounded-control bg-warning/10 p-3 text-sm text-warning"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: duration.base, ease: ease.standard }}
              >
                {notice}
              </m.p>
            ) : null}
          </AnimatePresence>
          <p className="mt-4 text-sm text-muted">
            {t.rich("agree", {
              terms: (c) => <Link href="/policies/terms" className="underline underline-offset-4">{c}</Link>,
              privacy: (c) => <Link href="/policies/privacy" className="underline underline-offset-4">{c}</Link>,
            })}
          </p>
          {env.NEXT_PUBLIC_DEMO_MODE ? <p className="mt-2 text-sm text-muted">{t("demoNote")}</p> : null}
        </Card>
      </FadeIn>
    </div>
  );
}
