"use client";
/** What a page shows when its code throws: an apology, "Try again" and a way home. Used by every error.tsx. */
import { useTranslations } from "next-intl";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";

export function PageError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("error");
  const tc = useTranslations("common2");
  const home = useTranslations("common");
  return (
    <div role="alert" className="mx-auto grid min-h-[60dvh] max-w-md place-content-center gap-4 px-4 text-center">
      <Icon name="alert" className="mx-auto h-10 w-10 text-warning" />
      <h1 className="text-2xl font-extrabold">{t("title")}</h1>
      <p className="text-muted">{t("body")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>{tc("retry")}</Button>
        <Link href="/" className={buttonStyles("secondary")}>{home("backHome")}</Link>
      </div>
    </div>
  );
}
