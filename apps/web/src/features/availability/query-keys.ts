/** Query-key factory for availability, so cache invalidation is consistent (Folder Structure §9.4). */
export const availabilityKeys = {
  all: ["availability"] as const,
  detail: (id: string) => ["availability", "detail", id] as const,
};
