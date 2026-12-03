/** Query-key factory for onboarding, so cache invalidation is consistent (Folder Structure §9.4). */
export const onboardingKeys = {
  all: ["onboarding"] as const,
  detail: (id: string) => ["onboarding", "detail", id] as const,
};
