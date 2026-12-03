/** Query-key factory for job-post, so cache invalidation is consistent (Folder Structure §9.4). */
export const jobPostKeys = {
  all: ["job-post"] as const,
  detail: (id: string) => ["job-post", "detail", id] as const,
};
