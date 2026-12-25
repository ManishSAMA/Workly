"use client";
/**
 * Account settings (API §10.5–§10.7): name, language, the two roles, sign out.
 *
 * New users land here after their first sign-in (features/auth/redirect.ts), so the screen
 * opens with a short welcome that asks for a name and a role. Adding a role returns a fresh
 * access token; the hook stores it so the worker/hire sections unlock at once.
 */
import { AnimatePresence, m } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { StaggerList } from "@/components/motion/StaggerList";
import { duration, ease } from "@/components/motion/tokens";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/errors";
import { signOut } from "@/lib/auth/refresh";
import { useAddCapability, useMe, useUpdateMe } from "../hooks";
import { displayNameSchema } from "../schema";

export function AccountSettingsScreen() {
  const t = useTranslations("account");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const update = useUpdateMe();
  const addCap = useAddCapability();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [capError, setCapError] = useState<string>();

  useEffect(() => {
    if (me.data) setName(me.data.display_name ?? "");
  }, [me.data]);

  if (me.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (me.isError) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  const data = me.data;
  const isNewcomer = data.capabilities.length === 0;

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    if (!displayNameSchema.safeParse(name).success) {
      setNameError(t("nameError"));
      return;
    }
    setNameError(undefined);
    try {
      await update.mutateAsync({ expected_version: data.version, display_name: name.trim() });
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === "STALE_VERSION") {
        await me.refetch();
        setNameError(t("staleVersion"));
      } else setNameError(t("saveError"));
    }
  }

  async function changeLanguage(next: "en" | "hi") {
    await update.mutateAsync({ expected_version: data.version, locale: next });
    router.replace(pathname, { locale: next });
  }

  async function add(cap: "worker" | "demand") {
    setCapError(undefined);
    try {
      await addCap.mutateAsync(cap);
    } catch (err) {
      setCapError(err instanceof ApiError && err.code === "PROFILE_INCOMPLETE" ? t("nameFirst") : t("saveError"));
    }
  }

  const roles = [
    { cap: "worker", code: "WORKER", icon: "briefcase", href: "/worker/dashboard" },
    { cap: "demand", code: "DEMAND", icon: "search", href: "/hire/dashboard" },
  ] as const;

  return (
    <FadeIn className="space-y-6">
      <ScreenHeader title={t("title")} description={t("phone", { phone: data.phone_e164 })} />

      <AnimatePresence>
        {isNewcomer ? (
          <m.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: duration.base, ease: ease.standard }}
            className="rounded-card bg-brand-soft p-5"
          >
            <h2 className="font-bold">{t("welcomeTitle")}</h2>
            <p className="mt-1 text-sm">{t("welcomeBody")}</p>
          </m.div>
        ) : null}
      </AnimatePresence>

      <Card>
        <form onSubmit={saveName} className="space-y-4" noValidate>
          <Input
            label={t("nameLabel")}
            hint={t("nameHint")}
            error={nameError}
            value={name}
            maxLength={60}
            autoComplete="name"
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={update.isPending || name.trim() === (data.display_name ?? "")}>
              {t("save")}
            </Button>
            <AnimatePresence>
              {saved ? (
                <m.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex items-center gap-1 text-sm text-success"
                  role="status"
                >
                  <Icon name="check" className="h-4 w-4" /> {t("saved")}
                </m.span>
              ) : null}
            </AnimatePresence>
          </div>
        </form>
        <div className="mt-6 border-t border-border pt-4">
          <p className="text-sm font-medium">{t("languageLabel")}</p>
          <div role="group" aria-label={t("languageLabel")} className="mt-2 flex gap-2">
            {(["en", "hi"] as const).map((l) => (
              <Button
                key={l}
                type="button"
                variant={locale === l ? "primary" : "secondary"}
                aria-pressed={locale === l}
                disabled={update.isPending}
                onClick={() => (locale === l ? undefined : void changeLanguage(l))}
              >
                {l === "en" ? "English" : "हिन्दी"}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <section>
        <h2 className="text-lg font-semibold">{t("rolesTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{t("rolesBody")}</p>
        <StaggerList
          className="mt-4 grid gap-4 sm:grid-cols-2"
          items={[...roles]}
          getKey={(r) => r.cap}
          renderItem={(r) => {
            const held = data.capabilities.includes(r.code);
            return (
              <Card className="flex h-full flex-col">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-control bg-brand-soft text-brand">
                    <Icon name={r.icon} />
                  </span>
                  {held ? <Badge tone="success">{t("active")}</Badge> : null}
                </div>
                <h3 className="mt-3 font-semibold">{t(`${r.cap}.title`)}</h3>
                <p className="mt-1 flex-1 text-sm text-muted">{t(`${r.cap}.body`)}</p>
                <div className="mt-4">
                  {held ? (
                    <Link href={r.href} className="text-sm font-bold underline decoration-2 underline-offset-4">
                      {t(`${r.cap}.open`)} →
                    </Link>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => void add(r.cap)}
                      disabled={addCap.isPending || !data.display_name}
                    >
                      <Icon name="plus" className="h-4 w-4" /> {t(`${r.cap}.add`)}
                    </Button>
                  )}
                </div>
              </Card>
            );
          }}
        />
        {!data.display_name ? <p className="mt-3 text-sm text-muted">{t("nameFirst")}</p> : null}
        {capError ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {capError}
          </p>
        ) : null}
      </section>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/settings/sessions" className="inline-flex items-center gap-2 text-sm font-bold underline decoration-2 underline-offset-4">
          <Icon name="shield" className="h-4 w-4" /> {t("devices")}
        </Link>
        <Button
          variant="ghost"
          className="text-danger"
          onClick={async () => {
            await signOut();
            router.replace("/sign-in");
          }}
        >
          {t("signOut")}
        </Button>
      </Card>
    </FadeIn>
  );
}
