// Route /worker/offers/[offerId] — thin by design: renders a screen from src/features/offers (Folder Structure §9.2).
import { OfferDetailScreen } from "@/features/offers";

export default function Page() {
  return <OfferDetailScreen />;
}
