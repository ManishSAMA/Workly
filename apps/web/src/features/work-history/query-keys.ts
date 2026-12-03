/** Query-key factory for work-history, so cache invalidation is consistent (Folder Structure §9.4). */
export const workHistoryKeys = {
  all: ["work-history"] as const,
  detail: (id: string) => ["work-history", "detail", id] as const,
};
