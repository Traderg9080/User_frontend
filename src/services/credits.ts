import { api } from "@/services/api-client";

export type UserCreditTransaction = {
  id: string;
  type: "ALLOCATION" | "DEDUCTION" | "BONUS" | "DAILY_REWARD" | "REFUND" | "AI_USAGE";
  amount: number;
  balanceAfter: number;
  reason: string;
  referenceId: string | null;
  createdAt: string;
};
export type UserCreditsOverview = {
  wallet: {
    balance: number;
    lifetimeEarned: number;
    lifetimeSpent: number;
    status: "ACTIVE" | "SUSPENDED";
    initialized: boolean;
    updatedAt: string;
  };
  ai: {
    daily: { used: number; limit: number | null; remaining: number | null; resetsAt: string; inputTokens: number; outputTokens: number };
    monthly: { requests: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number };
    allTime: { requests: number; successful: number; failed: number };
    creditCostPerRequest: number;
  };
  transactions: UserCreditTransaction[];
};
type CreditsEnvelope = { success: boolean; data: UserCreditsOverview; message?: string };

export async function getUserCreditsOverview(): Promise<UserCreditsOverview> {
  const response = await api.get<CreditsEnvelope>("/user/credits");
  if (!response.data?.success || !response.data.data) {
    throw new Error(response.data?.message || "Unable to load credit and usage information.");
  }
  return response.data.data;
}
