/** Query-key factory for admin-roles, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminRolesKeys = {
  all: ["admin-roles"] as const,
  detail: (id: string) => ["admin-roles", "detail", id] as const,
};
