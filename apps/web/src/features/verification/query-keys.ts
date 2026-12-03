/** Query-key factory for verification, so cache invalidation is consistent (Folder Structure §9.4). */
export const verificationKeys = {
  all: ["verification"] as const,
  detail: (id: string) => ["verification", "detail", id] as const,
};
