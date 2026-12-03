/** Query-key factory for worker-profile, so cache invalidation is consistent (Folder Structure §9.4). */
export const workerProfileKeys = {
  all: ["worker-profile"] as const,
  detail: (id: string) => ["worker-profile", "detail", id] as const,
};
