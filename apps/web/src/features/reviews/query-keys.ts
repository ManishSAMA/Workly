/** Query-key factory for reviews, so cache invalidation is consistent (Folder Structure §9.4). */
export const reviewsKeys = {
  all: ["reviews"] as const,
  detail: (id: string) => ["reviews", "detail", id] as const,
};
