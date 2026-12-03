/** Query-key factory for match-explanations, so cache invalidation is consistent (Folder Structure §9.4). */
export const matchExplanationsKeys = {
  all: ["match-explanations"] as const,
  detail: (id: string) => ["match-explanations", "detail", id] as const,
};
