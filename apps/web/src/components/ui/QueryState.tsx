"use client";
/**
 * QueryState: the loading, error and ready states of one query, the same on every screen.
 * Skeletons while the first answer is on its way, a retry card when it failed with nothing to
 * show, otherwise the children. A failed background refresh keeps the data that is there.
 */
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ErrorState } from "./ErrorState";
import { Skeleton } from "./Skeleton";

type Props<T> = {
  query: Pick<UseQueryResult<T>, "data" | "error" | "isError" | "refetch">;
  /** What to draw while loading; three card-sized blocks by default. */
  loading?: ReactNode;
  children: (data: NonNullable<T>) => ReactNode;
};

export function QueryState<T>({ query, loading, children }: Props<T>) {
  if (query.data != null) return <>{children(query.data as NonNullable<T>)}</>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <div aria-busy="true">
      {loading ?? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-card" />)}
        </div>
      )}
    </div>
  );
}
