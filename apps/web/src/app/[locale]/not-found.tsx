/** 404 inside a locale. */
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">{t("notFoundTitle")}</h1>
        <p className="text-muted">{t("notFoundBody")}</p>
        <Link href="/" className="font-bold underline decoration-2 underline-offset-4">{t("backHome")}</Link>
      </div>
    </main>
  );
}
