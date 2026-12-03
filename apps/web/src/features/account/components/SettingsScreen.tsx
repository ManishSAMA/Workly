"use client";
/**
 * Settings hub (/settings): one card per settings area. The hirer profile shows only with the
 * hiring role, and the admin console only for admins (the server checks again on each call).
 */
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { StaggerList } from "@/components/motion/StaggerList";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useSession } from "@/lib/auth/SessionProvider";
import { Link } from "@/i18n/navigation";

type Area = { href: string; icon: IconName; title: string; hint: string };

export function SettingsScreen() {
  const t = useTranslations("settingsHub");
  const { session } = useSession();
  const user = session?.user;
  const areas: Area[] = [
    { href: "/settings/account", icon: "user", title: t("account"), hint: t("accountHint") },
    { href: "/settings/verification", icon: "shield", title: t("verification"), hint: t("verificationHint") },
    { href: "/settings/sessions", icon: "settings", title: t("sessions"), hint: t("sessionsHint") },
    ...(user?.capabilities.includes("DEMAND")
      ? [{ href: "/hire/profile", icon: "briefcase" as const, title: t("hirer"), hint: t("hirerHint") }]
      : []),
    ...(user?.is_admin ? [{ href: "/admin", icon: "star" as const, title: t("admin"), hint: t("adminHint") }] : []),
  ];

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <StaggerList
        items={areas}
        getKey={(a) => a.href}
        className="grid gap-3 md:grid-cols-2"
        renderItem={(a) => (
          <Link href={a.href} className="block h-full">
            <Card className="flex h-full items-center gap-4 transition-shadow hover:shadow-lift">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                <Icon name={a.icon} />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{a.title}</span>
                <span className="block text-sm text-muted">{a.hint}</span>
              </span>
            </Card>
          </Link>
        )}
      />
      <Card className="flex items-center justify-between gap-3">
        <span className="font-semibold">{t("language")}</span>
        <LanguageSwitcher />
      </Card>
    </section>
  );
}
