"use client";
/**
 * Renders a list whose items enter one after another (search results, job feed).
 * Only the first `stagger.maxAnimated` items are delayed; later ones appear with the last batch,
 * so a long list never makes the user wait (SAD §12.10 "never delay a user from acting").
 * Items use `layout` so re-sorting after a filter change slides them to new positions.
 */
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { distance, duration, ease, spring, stagger } from "./tokens";
import { useReducedMotionSafe } from "./useReducedMotionSafe";

type StaggerListProps<T> = {
  items: T[];
  /** Stable key per item (an ID, never the index) so only NEW items animate. */
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  className?: string;
};

export function StaggerList<T>({ items, getKey, renderItem, className }: StaggerListProps<T>) {
  const reduced = useReducedMotionSafe();
  return (
    <ul className={className}>
      <AnimatePresence initial={true}>
        {items.map((item, i) => (
          <motion.li
            key={getKey(item)}
            layout={!reduced}
            initial={{ opacity: 0, y: reduced ? 0 : distance.cardRise }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: duration.base,
              ease: ease.standard,
              delay: Math.min(i, stagger.maxAnimated) * stagger.each,
              layout: spring.gentle,
            }}
          >
            {renderItem(item)}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
