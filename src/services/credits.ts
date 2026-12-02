import { api } from "@/services/api-client";

export type UserCreditTransaction = {
  id: string;
  type: "ALLOCATION" | "DEDUCTION" | "BONUS" | "DAILY_REWARD" | "REFUND" | "AI_USAGE";
  amount: number;
  balanceAfter: number;
  currencyCode?: "INR" | "USD" | null;
  currencyPerCredit?: number | null;
  reason: string;
  referenceId: string | null;
  createdAt: string;
};

export type AiTokenPurchaseRequest = {
  id: string;
  tokens: number;
  packCount: number;
  amount: number;
  currency: string;
  status: string;
  paymentMethod: string;
  paymentReference: string;
  proofName: string | null;
  reviewNotes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
};

export type WalletCreditTopupRequest = {
  id: string; credits: number; packCount: number; amount: number; currency: string; status: string;
  paymentMethod: string; paymentReference: string; proofName: string | null; reviewNotes: string | null;
  submittedAt: string; reviewedAt: string | null;
};

export type UserCreditsOverview = {
  wallet: {
    balance: number;
    currencyCode: "INR" | "USD";
    currencyPerCredit: number;
    monetaryValue: number;
    lifetimeEarned: number;
    lifetimeSpent: number;
    status: "ACTIVE" | "SUSPENDED";
    initialized: boolean;
    updatedAt: string;
  };
  walletCreditTopup: {
    enabled: boolean; creditsPerPack: number; priceInr: number; instructions: string;
    autoTokenConversionEnabled: boolean; aiTokensPerCredit: number; requests: WalletCreditTopupRequest[];
  };
  purchasedAiTokens: {
    balance: number;
    lifetimePurchased: number;
    lifetimeUsed: number;
    dailyUsed: number;
    enabled: boolean;
    tokensPerPack: number;
    priceInr: number;
    currency: "INR";
    instructions: string;
    requests: AiTokenPurchaseRequest[];
  };
  ai: {
    daily: { used: number; limit: number | null; remaining: number | null; resetsAt: string; inputTokens: number; outputTokens: number };
    monthly: { requests: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number };
    allTime: { requests: number; successful: number; failed: number };
    creditCostPerRequest: number;
    creditPricingMode: "OFF" | "PER_REQUEST" | "PER_TOKEN";
    aiTokensPerCredit: number;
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

export type ManualAiTokenPurchaseInput = {
  packCount: number;
  paymentMethod: "UPI" | "BANK" | "OTHER";
  paymentReference: string;
  notes: string;
  idempotencyKey: string;
  proof: File;
};

export async function submitManualAiTokenPurchase(input: ManualAiTokenPurchaseInput): Promise<AiTokenPurchaseRequest> {
  const form = new FormData();
  form.append("packCount", String(input.packCount));
  form.append("paymentMethod", input.paymentMethod);
  form.append("paymentReference", input.paymentReference);
  form.append("notes", input.notes);
  form.append("idempotencyKey", input.idempotencyKey);
  form.append("proof", input.proof);
  const response = await api.post<{ success: boolean; data?: { request: AiTokenPurchaseRequest }; message?: string }>(
    "/user/credits/ai-token-purchases/manual",
    form,
    { headers: { "Content-Type": undefined }, timeout: 120000 }
  );
  if (!response.data?.success || !response.data.data?.request) {
    throw new Error(response.data?.message || "Unable to submit the manual AI token purchase request.");
  }
  return response.data.data.request;
}


export type ManualWalletCreditTopupInput = {
  packCount: number;
  paymentMethod: "UPI" | "BANK" | "CRYPTO" | "OTHER";
  paymentReference: string;
  notes: string;
  idempotencyKey: string;
  proof: File;
};

export async function submitManualWalletCreditTopup(input: ManualWalletCreditTopupInput): Promise<WalletCreditTopupRequest> {
  const form = new FormData();
  form.append("packCount", String(input.packCount));
  form.append("paymentMethod", input.paymentMethod);
  form.append("paymentReference", input.paymentReference);
  form.append("notes", input.notes);
  form.append("idempotencyKey", input.idempotencyKey);
  form.append("proof", input.proof);
  const response = await api.post<{ success: boolean; data?: { request: WalletCreditTopupRequest }; message?: string }>(
    "/user/credits/wallet-topups/manual", form, { headers: { "Content-Type": undefined }, timeout: 120000 }
  );
  if (!response.data?.success || !response.data.data?.request) {
    throw new Error(response.data?.message || "Unable to submit the manual wallet-credit purchase request.");
  }
  return response.data.data.request;
}


export type WalletCreditConversionResult = {
  creditsConverted: number;
  tokensAdded: number;
  tokensPerCredit: number;
  walletCreditsRemaining: number;
  aiTokenBalance: number;
  alreadyProcessed: boolean;
};

export async function convertWalletCreditsToAiTokens(input: { credits: number; idempotencyKey: string }): Promise<WalletCreditConversionResult> {
  const response = await api.post<{ success: boolean; data?: WalletCreditConversionResult; message?: string }>(
    "/user/credits/wallet-topups/convert",
    input,
    { timeout: 30000 }
  );
  if (!response.data?.success || !response.data.data) {
    throw new Error(response.data?.message || "Unable to convert wallet credits into AI tokens.");
  }
  return response.data.data;
}
