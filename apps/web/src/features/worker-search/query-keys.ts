/** Query-key factory for worker-search, so cache invalidation is consistent (Folder Structure §9.4). */
export const workerSearchKeys = {
  all: ["worker-search"] as const,
  detail: (id: string) => ["worker-search", "detail", id] as const,
};
