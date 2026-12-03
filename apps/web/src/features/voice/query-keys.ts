/** Query-key factory for voice, so cache invalidation is consistent (Folder Structure §9.4). */
export const voiceKeys = {
  all: ["voice"] as const,
  detail: (id: string) => ["voice", "detail", id] as const,
};
