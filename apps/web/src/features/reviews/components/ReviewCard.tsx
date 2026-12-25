"use client";
/** One review: stars, who and which job, the comment and the public answer, if there is one. */
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/Card";
import { Stars } from "@/components/ui/Stars";
import type { Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

export function ReviewCard({ r, name, children }: { r: Row; name: string; children?: ReactNode }) {
  const t = useTranslations("reviews");
  const L = useLabels();
  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="flex items-center gap-2 font-bold"><Stars score={r.overall_score} /> {name}</p>
        {r.published_at ? <time dateTime={r.published_at} className="text-xs text-muted">{L.ago(r.published_at)}</time> : null}
      </div>
      {r.title ? <p className="text-sm text-muted">{r.title}</p> : null}
      {r.comment ? <p className="text-pretty">{r.comment}</p> : null}
      {r.response ? (
        <div className="border-l-2 border-fg pl-3 text-sm">
          <p className="font-bold">{t("answer")}</p>
          <p className="text-pretty">{r.response}</p>
        </div>
      ) : null}
      {children}
    </Card>
  );
}
