/** Title and optional one-line description at the top of a screen, with the standard entrance. */
import type { ReactNode } from "react";
import { FadeIn } from "@/components/motion/FadeIn";

export function ScreenHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <FadeIn>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
          {description ? <p className="mt-1 text-muted">{description}</p> : null}
        </div>
        {action}
      </div>
    </FadeIn>
  );
}
