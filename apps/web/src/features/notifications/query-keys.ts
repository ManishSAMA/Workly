/** Query-key factory for notifications, so cache invalidation is consistent (Folder Structure §9.4). */
export const notificationsKeys = {
  all: ["notifications"] as const,
  detail: (id: string) => ["notifications", "detail", id] as const,
};
