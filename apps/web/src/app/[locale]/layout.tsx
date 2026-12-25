/**
 * Locale layout: <html lang>, translations and every client provider (Folder Structure §9.1).
 * Unknown locales 404 here, so /fr/... never renders.
 */
import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono, Noto_Sans_Devanagari } from "next/font/google";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { THEME_SCRIPT } from "@/components/layout/ThemeSwitcher";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/site";
import { AppProviders } from "@/providers/AppProviders";

// Self-hosted at build time by next/font: no request to Google from the user's phone.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-mono", display: "swap" });
const deva = Noto_Sans_Devanagari({ subsets: ["devanagari"], weight: ["400", "600", "700"], variable: "--font-deva", display: "swap" });

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "landing" });
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: "Workly", template: "%s · Workly" },
    description: t("subtitle"),
    icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
    openGraph: { type: "website", siteName: "Workly", description: t("subtitle"), images: ["/icons/icon-512.png"] },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // lets the bottom nav use env(safe-area-inset-bottom)
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1ede4" },
    { media: "(prefers-color-scheme: dark)", color: "#111214" },
  ],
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
    // suppressHydrationWarning: THEME_SCRIPT may set data-theme on <html> before React hydrates.
    <html lang={locale} suppressHydrationWarning className={`${archivo.variable} ${mono.variable} ${deva.variable}`}>
      <body className="font-sans">
        {/* First in <body>, so it still runs before the first paint. In an own <head> element it made
            React lose its place while hydrating, in about one page load of ten (error 418). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
          {t("skipToContent")}
        </a>
        <NextIntlClientProvider>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
