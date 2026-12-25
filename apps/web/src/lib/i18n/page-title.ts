/** Browser-tab title of a page: `export const generateMetadata = pageTitle("myJobs")` (messages `titles.*`). */
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

type Props = { params: Promise<{ locale: string }> };

export function pageTitle(key: string) {
  return async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: "titles" });
    return { title: t(key) };
  };
}
