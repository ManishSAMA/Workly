/**
 * Landing page (/). Server component for fast first paint; the animated pieces are small
 * client components (HeroCards, FadeIn, AnimatedNumber) so the page ships little JavaScript.
 *
 * Animations (SAD §12.10): hero cards float in with a stagger, counters count up, and the
 * "how it works" steps fade in as they scroll into view, once. All honour reduced motion.
 */
import { getTranslations } from "next-intl/server";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { FadeIn } from "@/components/motion/FadeIn";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { HeroCards } from "./HeroCards";

export async function LandingScreen() {
  const t = await getTranslations("landing");
  const steps: Array<{ icon: IconName; title: string; body: string }> = [
    { icon: "mic", title: t("step1Title"), body: t("step1Body") },
    { icon: "search", title: t("step2Title"), body: t("step2Body") },
    { icon: "check", title: t("step3Title"), body: t("step3Body") },
  ];
  const stats: Array<{ value: number; label: string }> = [
    { value: 120, label: t("statWorkers") },
    { value: 12, label: t("statTrades") },
    { value: 5, label: t("statMinutes") },
  ];

  return (
    <>
      {/* Hero: one column on phones, text + cards side by side from lg. */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -top-40 left-1/2 h-[32rem] w-[32rem] -translate-x-1/2 rounded-full bg-brand/15 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-content items-center gap-12 px-4 py-14 md:py-20 lg:grid-cols-2">
          <FadeIn>
            <p className="text-sm font-semibold uppercase tracking-wider text-brand">{t("eyebrow")}</p>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">{t("title")}</h1>
            <p className="mt-4 max-w-xl text-lg text-muted">{t("subtitle")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/worker/dashboard"
                className="inline-flex min-h-touch items-center justify-center rounded-pill bg-brand px-6 font-semibold text-brand-fg shadow-card transition-transform active:scale-[0.97]"
              >
                {t("ctaWork")}
              </Link>
              <Link
                href="/hire/dashboard"
                className="inline-flex min-h-touch items-center justify-center rounded-pill border border-border bg-surface px-6 font-semibold transition-transform active:scale-[0.97]"
              >
                {t("ctaHire")}
              </Link>
            </div>
            <dl className="mt-10 grid grid-cols-3 gap-4 text-center sm:text-left">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col-reverse">
                  <dt className="text-xs text-muted sm:text-sm">{s.label}</dt>
                  <dd className="text-3xl font-bold text-fg">
                    <AnimatedNumber value={s.value} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-muted">{t("sampleNote")}</p>
          </FadeIn>
          <HeroCards />
        </div>
      </section>

      {/* How it works: 1 column on phones, 3 from md. */}
      <section className="mx-auto max-w-content px-4 pb-20">
        <h2 className="text-2xl font-bold tracking-tight">{t("howTitle")}</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title}>
              <FadeIn delay={i * 0.08} className="h-full rounded-card border border-border bg-surface p-6 shadow-card">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Icon name={s.icon} />
                </span>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted">{s.body}</p>
              </FadeIn>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
