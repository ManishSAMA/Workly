"use client";
/**
 * Settings hub (/settings): one quiet, single-column grouped list (Account, Trust and safety,
 * Preferences, Admin). Each row is a 64 px link with a chevron; language and appearance are
 * changed in place. The hirer profile shows only with the hiring role, and the admin console
 * only for admins (the server checks again on each call).
 */
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeSwitcher } from "@/components/layout/ThemeSwitcher";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useSession } from "@/lib/auth/SessionProvider";
import { Link } from "@/i18n/navigation";

type Area = { href: string; icon: IconName; title: string; hint: string };

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label}>
      <h2 className="mb-2 px-1 font-mono text-xs font-bold uppercase tracking-wide text-muted">{label}</h2>
      <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">{children}</ul>
    </section>
  );
}

function LinkRow({ a }: { a: Area }) {
  return (
    <li>
      <Link href={a.href} className="group flex min-h-16 items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-2">
        <Icon name={a.icon} className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{a.title}</span>
          <span className="block text-sm text-muted">{a.hint}</span>
        </span>
        <Icon name="chevronRight" className="h-5 w-5 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-1 group-hover:text-fg" />
      </Link>
    </li>
  );
}

export function SettingsScreen() {
  const t = useTranslations("settingsHub");
  const { session } = useSession();
  const user = session?.user;

  return (
    <section className="max-w-2xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <Group label={t("groupAccount")}>
        <LinkRow a={{ href: "/settings/account", icon: "user", title: t("account"), hint: t("accountHint") }} />
        {user?.capabilities.includes("WORKER") ? (
          <LinkRow a={{ href: "/worker/profile", icon: "briefcase", title: t("worker"), hint: t("workerHint") }} />
        ) : null}
        {user?.capabilities.includes("DEMAND") ? (
          <LinkRow a={{ href: "/hire/profile", icon: "briefcase", title: t("hirer"), hint: t("hirerHint") }} />
        ) : null}
      </Group>
      <Group label={t("groupTrust")}>
        <LinkRow a={{ href: "/settings/verification", icon: "shield", title: t("verification"), hint: t("verificationHint") }} />
        <LinkRow a={{ href: "/settings/privacy", icon: "lock", title: t("privacy"), hint: t("privacyHint") }} />
        <LinkRow a={{ href: "/settings/blocked-users", icon: "ban", title: t("blocked"), hint: t("blockedHint") }} />
        <LinkRow a={{ href: "/reports", icon: "flag", title: t("reports"), hint: t("reportsHint") }} />
        <LinkRow a={{ href: "/settings/sessions", icon: "phone", title: t("sessions"), hint: t("sessionsHint") }} />
      </Group>
      <Group label={t("groupPrefs")}>
        <LinkRow a={{ href: "/settings/notifications", icon: "bell", title: t("notifications"), hint: t("notificationsHint") }} />
        <li className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Icon name="globe" className="h-5 w-5 shrink-0" />
          <span className="flex-1 font-bold">{t("language")}</span>
          <LanguageSwitcher />
        </li>
        <li className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Icon name="sun" className="h-5 w-5 shrink-0" />
          <span className="flex-1 font-bold">{t("appearance")}</span>
          <ThemeSwitcher />
        </li>
      </Group>
      {user?.is_admin ? (
        <Group label={t("groupAdmin")}>
          <LinkRow a={{ href: "/admin", icon: "settings", title: t("admin"), hint: t("adminHint") }} />
        </Group>
      ) : null}
    </section>
  );
}
