/** Query-key factory for account, so cache invalidation is consistent (Folder Structure §9.4). */
export const accountKeys = {
  all: ["account"] as const,
  me: (userId: string) => ["account", "me", userId] as const,
  sessions: (userId: string) => ["account", "sessions", userId] as const,
};
