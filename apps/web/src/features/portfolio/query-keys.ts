/** Query-key factory for portfolio, so cache invalidation is consistent (Folder Structure §9.4). */
export const portfolioKeys = {
  all: ["portfolio"] as const,
  detail: (id: string) => ["portfolio", "detail", id] as const,
};
