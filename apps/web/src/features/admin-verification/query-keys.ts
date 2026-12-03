/** Query-key factory for admin-verification, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminVerificationKeys = {
  all: ["admin-verification"] as const,
  detail: (id: string) => ["admin-verification", "detail", id] as const,
};
