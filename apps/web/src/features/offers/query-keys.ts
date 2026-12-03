/** Query-key factory for offers, so cache invalidation is consistent (Folder Structure §9.4). */
export const offersKeys = {
  all: ["offers"] as const,
  detail: (id: string) => ["offers", "detail", id] as const,
};
