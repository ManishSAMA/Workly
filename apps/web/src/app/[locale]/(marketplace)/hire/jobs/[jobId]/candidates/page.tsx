// Route /hire/jobs/[jobId]/candidates — thin by design: renders a screen from src/features/candidates (Folder Structure §9.2).
import { CandidatesScreen } from "@/features/candidates";
import { pageTitle } from "@/lib/i18n/page-title";

export const generateMetadata = pageTitle("candidates");

export default function Page() {
  return <CandidatesScreen />;
}
