/** The Privacy Notice and the Terms (/policies/privacy, /policies/terms). The text is in policy-content.ts. */
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { POLICIES, UPDATED, type Policy } from "../policy-content";

export function PolicyScreen({ policy }: { policy: Policy }) {
  const t = useTranslations("policy");
  const locale = useLocale() === "hi" ? "hi" : "en";
  const other = policy === "privacy" ? "terms" : "privacy";
  const date = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "long" }).format(new Date(UPDATED));
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 md:py-14">
      <h1 className="display text-5xl md:text-6xl">{t(`${policy}.title`)}</h1>
      <p className="mt-3 text-lg text-pretty">{t(`${policy}.lead`)}</p>
      <p className="mt-1 text-sm text-muted">{t("updated", { date })}</p>
      <div className="mt-8 divide-y divide-border border-y border-border">
        {POLICIES[policy][locale].map((s) => (
          <section key={s.title} className="grid gap-2 py-6 md:grid-cols-[14rem_1fr] md:gap-6">
            <h2 className="text-lg font-bold">{s.title}</h2>
            <div className="space-y-2 text-pretty">{s.body.map((p) => <p key={p}>{p}</p>)}</div>
          </section>
        ))}
      </div>
      <Link href={`/policies/${other}`} className="mt-6 inline-flex min-h-touch items-center font-bold underline">{t(`${other}.title`)}</Link>
    </article>
  );
}
