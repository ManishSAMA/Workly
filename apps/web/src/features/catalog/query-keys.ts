/** Query-key factory for catalog, so cache invalidation is consistent (Folder Structure §9.4). */
export const catalogKeys = {
  all: ["catalog"] as const,
  detail: (id: string) => ["catalog", "detail", id] as const,
};
