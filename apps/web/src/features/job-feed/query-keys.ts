/** Query-key factory for job-feed, so cache invalidation is consistent (Folder Structure §9.4). */
export const jobFeedKeys = {
  all: ["job-feed"] as const,
  detail: (id: string) => ["job-feed", "detail", id] as const,
};
