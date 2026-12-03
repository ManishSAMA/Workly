/**
 * A screen that is planned but not built yet: title, one-line purpose, and the backend
 * endpoints it will use, so a developer opening the page knows exactly what to build.
 */
import { getTranslations } from "next-intl/server";
import { FadeIn } from "@/components/motion/FadeIn";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";

type PlaceholderScreenProps = { title: string; description: string; endpoints: string };

export async function PlaceholderScreen({ title, description, endpoints }: PlaceholderScreenProps) {
  const t = await getTranslations();
  return (
    <section className="space-y-6">
      <FadeIn>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
          <Badge tone="warning">{t("common.comingSoon")}</Badge>
        </div>
        <p className="mt-2 text-muted">{description}</p>
      </FadeIn>
      <FadeIn delay={0.08}>
        <EmptyState
          title={t("placeholder.body")}
          body={`${t("placeholder.endpoints")}: ${endpoints}`}
        />
      </FadeIn>
    </section>
  );
}
