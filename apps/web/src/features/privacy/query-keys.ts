/** Query-key factory for privacy, so cache invalidation is consistent (Folder Structure §9.4). */
export const privacyKeys = {
  all: ["privacy"] as const,
  detail: (id: string) => ["privacy", "detail", id] as const,
};
