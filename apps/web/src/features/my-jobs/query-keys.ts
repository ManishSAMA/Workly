/** Query-key factory for my-jobs, so cache invalidation is consistent (Folder Structure §9.4). */
export const myJobsKeys = {
  all: ["my-jobs"] as const,
  detail: (id: string) => ["my-jobs", "detail", id] as const,
};
