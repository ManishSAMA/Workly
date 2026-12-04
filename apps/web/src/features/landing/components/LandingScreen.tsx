/**
 * Landing page (/), Workshop Craft. Server component for fast first paint; the only client
 * piece is DispatchDemo.
 *
 * Layout: the hero is a Sector map. A printed label (headline, promise, two actions) sits on it,
 * and a live dispatch demo plays on the right. A marigold measuring tape shows the sample
 * workers' distances. "How it works" is three ruled columns. Motion honours reduced motion.
 */
import { getTranslations } from "next-intl/server";
import { DistanceRuler } from "@/components/domain/DistanceRuler";
import { SectorMap } from "@/components/domain/SectorMap";
import { Icon } from "@/components/ui/Icon";
import { buttonStyles } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { DispatchDemo } from "./DispatchDemo";

export async function LandingScreen() {
  const t = await getTranslations("landing");
  const steps = [
    { title: t("step1Title"), body: t("step1Body") },
    { title: t("step2Title"), body: t("step2Body") },
    { title: t("step3Title"), body: t("step3Body") },
  ];

  return (
    <>
      <section className="relative overflow-hidden">
        <SectorMap className="absolute inset-0 text-fg" />
        <div className="relative mx-auto grid max-w-content gap-6 px-4 py-8 md:py-12 lg:grid-cols-[minmax(0,36rem)_1fr] lg:gap-10">
          <div className="self-start rounded-card border border-fg bg-surface p-6 shadow-hard-lg md:p-8">
            <p className="spec border-success text-success">
              <Icon name="check" className="h-3.5 w-3.5" /> {t("live")}
            </p>
            <h1 className="display mt-4 text-5xl md:text-6xl">
              {t.rich("title", { mark: (c) => <mark className="bg-accent px-1 text-accent-fg">{c}</mark> })}
            </h1>
            <p className="mt-4 text-lg text-muted text-pretty">{t("subtitle")}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link href="/hire/dashboard" className={buttonStyles("primary", "min-h-14 px-7 text-lg")}>
                {t("ctaHire")} <Icon name="arrowRight" className="h-5 w-5" />
              </Link>
              <Link href="/worker/dashboard" className={buttonStyles("secondary", "min-h-14 px-7 text-lg")}>
                {t("ctaWork")}
              </Link>
            </div>
          </div>
          <DispatchDemo />
        </div>
      </section>

      <DistanceRuler
        title={t("rulerTitle")}
        marks={[
          { id: "rk", label: "RK", km: 1.4, highlight: true },
          { id: "sy", label: "SY", km: 2.1 },
          { id: "pv", label: "PV", km: 2.6 },
          { id: "av", label: "AV", km: 3.2 },
        ]}
      />

      <section aria-labelledby="how" className="border-b border-fg">
        <h2 id="how" className="sr-only">{t("howTitle")}</h2>
        <ol className="mx-auto grid max-w-content md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="border-fg px-4 py-8 md:px-8 [&+&]:border-t md:[&+&]:border-l md:[&+&]:border-t-0">
              <span className="spec bg-fg text-bg num">0{i + 1}</span>
              <h3 className="display mt-3 text-2xl md:text-3xl">{s.title}</h3>
              <p className="mt-2 text-muted text-pretty">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
