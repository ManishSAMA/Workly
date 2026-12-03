/** Query-key factory for admin-moderation, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminModerationKeys = {
  all: ["admin-moderation"] as const,
  detail: (id: string) => ["admin-moderation", "detail", id] as const,
};
