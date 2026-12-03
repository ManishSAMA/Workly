/** Query-key factory for admin-reports, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminReportsKeys = {
  all: ["admin-reports"] as const,
  detail: (id: string) => ["admin-reports", "detail", id] as const,
};
