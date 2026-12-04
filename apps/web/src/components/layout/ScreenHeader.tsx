/** Title and optional one-line description at the top of a screen, with the standard entrance. */
import type { ReactNode } from "react";
import { FadeIn } from "@/components/motion/FadeIn";

export function ScreenHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <FadeIn>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-4xl md:text-5xl">{title}</h1>
          {description ? <div className="mt-1.5 max-w-prose text-muted text-pretty">{description}</div> : null}
        </div>
        {action}
      </div>
    </FadeIn>
  );
}
