/** Query-key factory for admin-system, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminSystemKeys = {
  all: ["admin-system"] as const,
  detail: (id: string) => ["admin-system", "detail", id] as const,
};
