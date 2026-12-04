"use client";
/**
 * ConsentGate: a signed-in user must accept the Terms and the Privacy Notice (TERMS_PRIVACY)
 * before any marketplace screen. Until then it shows the consent card instead of the page.
 * The session's `pending_consents` (from sign-in and /auth/refresh) says if it is needed;
 * the server also lists it on GET /me, so a skipped gate never hides the requirement.
 * Endpoint: POST /privacy/consents { purpose: "TERMS_PRIVACY" }
 */
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { FadeIn } from "@/components/motion/FadeIn";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api/marketplace";
import { useSession } from "@/lib/auth/SessionProvider";
import { sessionStore } from "@/lib/auth/session-store";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

export function ConsentGate({ children }: { children: ReactNode }) {
  const { session } = useSession();
  if (session?.user.pending_consents.includes("TERMS_PRIVACY")) return <ConsentCard />;
  return <>{children}</>;
}

function ConsentCard() {
  const t = useTranslations("consent");
  const L = useLabels();
  const [checked, setChecked] = useState(false);
  const accept = useMutation({
    mutationFn: () => api.grantConsent("TERMS_PRIVACY"),
    onSuccess: (r) => {
      const s = sessionStore.get();
      if (s) sessionStore.update({ user: { ...s.user, pending_consents: r.pending } });
    },
  });
  const points = [
    { icon: "shield" as const, text: t("p1") },
    { icon: "map" as const, text: t("p2") },
    { icon: "settings" as const, text: t("p3") },
  ];

  return (
    <FadeIn>
      <Card className="mx-auto max-w-lg space-y-5 rounded-hero p-6 md:p-8">
        <div>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{t("title")}</h1>
          <p className="mt-2 text-muted text-pretty">{t("lead")}</p>
        </div>
        <ul className="space-y-3">
          {points.map((p) => (
            <li key={p.text} className="flex gap-3 text-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-brand-soft text-brand">
                <Icon name={p.icon} className="h-4 w-4" />
              </span>
              <span className="pt-1.5">{p.text}</span>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
          <Link href="/policies/terms" className="font-bold underline decoration-2 underline-offset-4">{t("readTerms")}</Link>
          <Link href="/policies/privacy" className="font-bold underline decoration-2 underline-offset-4">{t("readPrivacy")}</Link>
        </p>
        <label className="flex min-h-touch cursor-pointer items-center gap-3 rounded-control border border-border px-4 text-sm">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="h-5 w-5 accent-brand" />
          {t("check")}
        </label>
        {accept.isError ? <p role="alert" className="text-sm text-danger">{L.error(accept.error)}</p> : null}
        <Button block disabled={!checked || accept.isPending} onClick={() => accept.mutate()}>
          {t("accept")}
        </Button>
      </Card>
    </FadeIn>
  );
}
