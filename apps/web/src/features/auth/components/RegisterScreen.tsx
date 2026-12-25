/**
 * Create an account (/register): choose work or hiring, then sign in with a phone number. There is
 * no separate sign-up call: the first sign-in creates the account (API §10.2).
 */
import { useTranslations } from "next-intl";
import { FadeIn } from "@/components/motion/FadeIn";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";

const SIDES = [
  { key: "worker", next: "/worker/onboarding", icon: "briefcase" },
  { key: "hire", next: "/hire/jobs/new", icon: "search" },
] as const;

export function RegisterScreen() {
  const t = useTranslations("register");
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-12">
      <FadeIn className="space-y-2">
        <h1 className="display text-5xl md:text-6xl">{t("title")}</h1>
        <p className="max-w-prose text-lg text-muted">{t("description")}</p>
      </FadeIn>
      <div className="grid gap-4 md:grid-cols-2">
        {SIDES.map((s, i) => (
          <FadeIn key={s.key} delay={0.05 * (i + 1)}>
            <Card className="flex h-full flex-col gap-4 border-fg p-6 shadow-hard">
              <Icon name={s.icon} className="h-8 w-8" />
              <h2 className="text-2xl font-extrabold">{t(`${s.key}.title`)}</h2>
              <ul className="space-y-2">
                {["one", "two", "three"].map((n) => (
                  <li key={n} className="flex gap-2"><Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-success" /> {t(`${s.key}.${n}`)}</li>
                ))}
              </ul>
              <Link href={`/sign-in?next=${encodeURIComponent(s.next)}`} className={buttonStyles("primary", "mt-auto")}>{t(`${s.key}.cta`)}</Link>
            </Card>
          </FadeIn>
        ))}
      </div>
      <p className="text-muted">{t("have")} <Link href="/sign-in" className="font-bold text-fg underline">{t("signIn")}</Link></p>
    </div>
  );
}
