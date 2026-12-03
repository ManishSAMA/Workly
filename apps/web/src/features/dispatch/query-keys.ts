/** Query-key factory for dispatch, so cache invalidation is consistent (Folder Structure §9.4). */
export const dispatchKeys = {
  all: ["dispatch"] as const,
  detail: (id: string) => ["dispatch", "detail", id] as const,
};
