/** Query-key factory for candidates, so cache invalidation is consistent (Folder Structure §9.4). */
export const candidatesKeys = {
  all: ["candidates"] as const,
  detail: (id: string) => ["candidates", "detail", id] as const,
};
