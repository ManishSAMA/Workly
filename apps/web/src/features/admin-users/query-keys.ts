/** Query-key factory for admin-users, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminUsersKeys = {
  all: ["admin-users"] as const,
  detail: (id: string) => ["admin-users", "detail", id] as const,
};
