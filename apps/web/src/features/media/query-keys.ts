/** Query-key factory for media, so cache invalidation is consistent (Folder Structure §9.4). */
export const mediaKeys = {
  all: ["media"] as const,
  detail: (id: string) => ["media", "detail", id] as const,
};
