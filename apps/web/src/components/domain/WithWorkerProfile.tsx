"use client";
/**
 * The caller's own worker profile. `useWorkerProfile` answers null when there is none yet, and
 * `WithWorkerProfile` draws its children only when there is one: before that it leads to the
 * set-up steps, because photos, hours and past jobs all hang off a profile.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { buttonStyles } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { ApiError } from "@/lib/api/errors";
import { api, type Row } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";

export function useWorkerProfile() {
  return useQuery({
    queryKey: ["worker-profile"],
    queryFn: () => api.workerProfile().catch((e): null => {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }),
  });
}

export function CreateProfile() {
  const t = useTranslations("workerDashboard");
  return (
    <EmptyState icon="user" title={t("createTitle")} body={t("createBody")}
      action={<Link href="/worker/onboarding" className={buttonStyles("primary")}>{t("createCta")}</Link>} />
  );
}

export function WithWorkerProfile({ children }: { children: (p: Row) => ReactNode }) {
  const profile = useWorkerProfile();
  if (profile.data === null) return <CreateProfile />;
  return <QueryState query={profile}>{children}</QueryState>;
}
