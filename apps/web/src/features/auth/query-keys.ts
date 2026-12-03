/** Query-key factory for auth, so cache invalidation is consistent (Folder Structure §9.4). */
export const authKeys = {
  all: ["auth"] as const,
  detail: (id: string) => ["auth", "detail", id] as const,
};
