/** Query-key factory for applications, so cache invalidation is consistent (Folder Structure §9.4). */
export const applicationsKeys = {
  all: ["applications"] as const,
  detail: (id: string) => ["applications", "detail", id] as const,
};
