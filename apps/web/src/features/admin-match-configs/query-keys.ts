/** Query-key factory for admin-match-configs, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminMatchConfigsKeys = {
  all: ["admin-match-configs"] as const,
  detail: (id: string) => ["admin-match-configs", "detail", id] as const,
};
