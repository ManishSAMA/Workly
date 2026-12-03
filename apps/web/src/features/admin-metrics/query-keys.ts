/** Query-key factory for admin-metrics, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminMetricsKeys = {
  all: ["admin-metrics"] as const,
  detail: (id: string) => ["admin-metrics", "detail", id] as const,
};
