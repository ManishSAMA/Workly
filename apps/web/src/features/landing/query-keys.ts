/** Query-key factory for landing, so cache invalidation is consistent (Folder Structure §9.4). */
export const landingKeys = {
  all: ["landing"] as const,
  detail: (id: string) => ["landing", "detail", id] as const,
};
