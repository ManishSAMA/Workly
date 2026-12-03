/** Query-key factory for admin-jobs, so cache invalidation is consistent (Folder Structure §9.4). */
export const adminJobsKeys = {
  all: ["admin-jobs"] as const,
  detail: (id: string) => ["admin-jobs", "detail", id] as const,
};
