/** Query-key factory for demand-profile, so cache invalidation is consistent (Folder Structure §9.4). */
export const demandProfileKeys = {
  all: ["demand-profile"] as const,
  detail: (id: string) => ["demand-profile", "detail", id] as const,
};
