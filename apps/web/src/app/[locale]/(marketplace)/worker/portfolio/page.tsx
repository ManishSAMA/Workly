// Route /worker/portfolio — thin by design: renders a screen from src/features/portfolio (Folder Structure §9.2).
import { PortfolioScreen } from "@/features/portfolio";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("portfolio");

export default function Page() {
  return <PortfolioScreen />;
}
