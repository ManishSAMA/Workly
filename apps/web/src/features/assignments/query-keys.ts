/** Query-key factory for assignments, so cache invalidation is consistent (Folder Structure §9.4). */
export const assignmentsKeys = {
  all: ["assignments"] as const,
  detail: (id: string) => ["assignments", "detail", id] as const,
};
