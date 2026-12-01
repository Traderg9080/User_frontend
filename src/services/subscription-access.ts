import { api } from "@/services/api-client";

type SubscriptionAccessEnvelope = {
  success: boolean;
  data?: SubscriptionAccess;
  message?: string;
};

/**
 * Entitlements returned by the authenticated API for the current account.
 * `modules` contains the selected menu slugs stored in SubscriptionPlan.modules.
 */
export type SubscriptionAccess = {
  hasActiveSubscription: boolean;
  planId: string | null;
  planName: string | null;
  expiresAt: string | null;
  modules: string[];
  /** True when this is the configured default Free plan, not a purchased plan. */
  isDefaultFree?: boolean;
  /** null means no plan-level daily AI cap; Free accounts default to 2. */
  aiAnalysesPerDay?: number | null;
  aiTokensPerDay?: number | null;
  aiTokensPerMonth?: number | null;
  aiMonthlyBudgetUsd?: number | null;
  aiUsage?: {
    limit: number | null;
    used: number;
    remaining: number | null;
    resetsAt: string;
  };
};

export async function getSubscriptionAccess(): Promise<SubscriptionAccess> {
  const response = await api.get<SubscriptionAccessEnvelope>("/user/subscriptions/access", { timeout: 15000 });
  const access = response.data?.data;
  if (!response.data?.success || !access || !Array.isArray(access.modules)) {
    throw new Error("The subscription access response is invalid.");
  }
  return {
    hasActiveSubscription: Boolean(access.hasActiveSubscription),
    planId: access.planId ?? null,
    planName: access.planName ?? null,
    expiresAt: access.expiresAt ?? null,
    modules: access.modules.filter((value): value is string => typeof value === "string"),
    isDefaultFree: Boolean(access.isDefaultFree ?? !access.hasActiveSubscription),
    aiAnalysesPerDay: typeof access.aiAnalysesPerDay === "number" ? access.aiAnalysesPerDay : (access.aiAnalysesPerDay === null ? null : (!access.hasActiveSubscription ? 2 : null)),
    aiTokensPerDay: typeof access.aiTokensPerDay === "number" ? access.aiTokensPerDay : null,
    aiTokensPerMonth: typeof access.aiTokensPerMonth === "number" ? access.aiTokensPerMonth : null,
    aiMonthlyBudgetUsd: typeof access.aiMonthlyBudgetUsd === "number" ? access.aiMonthlyBudgetUsd : null,
    aiUsage: access.aiUsage && typeof access.aiUsage === "object"
      ? {
          limit: typeof access.aiUsage.limit === "number" ? access.aiUsage.limit : null,
          used: Number.isFinite(access.aiUsage.used) ? Math.max(0, Number(access.aiUsage.used)) : 0,
          remaining: typeof access.aiUsage.remaining === "number" ? Math.max(0, access.aiUsage.remaining) : null,
          resetsAt: typeof access.aiUsage.resetsAt === "string" ? access.aiUsage.resetsAt : new Date().toISOString(),
        }
      : undefined,
  };
}
