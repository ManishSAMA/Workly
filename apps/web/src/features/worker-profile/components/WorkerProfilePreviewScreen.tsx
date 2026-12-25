"use client";
/** The worker's own profile, exactly as hirers see it (/worker/profile/preview). Works before publishing too. */
import { useTranslations } from "next-intl";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { WorkerProfileView } from "@/features/worker-search";
import { useSession } from "@/lib/auth/SessionProvider";
import { Link } from "@/i18n/navigation";

export function WorkerProfilePreviewScreen() {
  const t = useTranslations("preview");
  const { session } = useSession();
  if (!session) return null;
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-3 bg-surface-2">
        <p className="text-sm font-semibold">{t("note")}</p>
        <Link href="/worker/profile" className={buttonStyles("secondary")}>{t("edit")}</Link>
      </Card>
      <WorkerProfileView userId={session.user.id} />
    </div>
  );
}
