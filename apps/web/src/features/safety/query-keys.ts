/** Query-key factory for safety, so cache invalidation is consistent (Folder Structure §9.4). */
export const safetyKeys = {
  all: ["safety"] as const,
  detail: (id: string) => ["safety", "detail", id] as const,
};
