/** Query-key factory for admin-audit, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminAuditKeys = {
  all: ["admin-audit"] as const,
  detail: (id: string) => ["admin-audit", "detail", id] as const,
};
