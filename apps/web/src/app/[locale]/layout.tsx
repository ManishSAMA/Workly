/**
 * Locale layout: <html lang>, translations and every client provider (Folder Structure §9.1).
 * Unknown locales 404 here, so /fr/... never renders.
 */
import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";
import { AppProviders } from "@/providers/AppProviders";

export const metadata: Metadata = {
  title: { default: "Workly", template: "%s · Workly" },
  description: "Hire skilled workers nearby, or find work near you.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // lets the bottom nav use env(safe-area-inset-bottom)
  themeColor: "#0f766e",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("common");

  return (
    <html lang={locale}>
      <body className="font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
          {t("skipToContent")}
        </a>
        {env.NEXT_PUBLIC_DEMO_MODE ? (
          <div className="pointer-events-none fixed left-1/2 top-0 z-50 -translate-x-1/2 rounded-b-lg bg-warning px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            {t("demo")}
          </div>
        ) : null}
        <NextIntlClientProvider>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
