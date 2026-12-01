import { apiRequest } from "./api-client";

export type PublicChallengePlan = {
  id: string; name: string; steps: string; accountSize: string; entryFee: string; currency: string;
  profitTargetPhase1: string; profitTargetPhase2: string; maxDailyDrawdown: string;
  maxTotalDrawdown: string; drawdownType: string; minimumTradingDays: string;
  maximumTradingDays: string; leverage: string; profitSplit: string; refundableFee: boolean; notes: string;
};
export type PublicPropFirm = {
  id: string; name: string; website: string; referralUrl: string; logoUrl: string;
  headquarters: string; foundedYear: string; description: string; supportEmail: string;
  platformNames: string[]; markets: string[]; supportedCountries: string[]; restrictedCountries: string[];
  payoutFrequency: string; firstPayoutAfter: string; payoutMethods: string[]; minimumPayout: string;
  scalingPlan: string; newsTradingAllowed: boolean; overnightHoldingAllowed: boolean;
  weekendHoldingAllowed: boolean; eaAllowed: boolean; copyTradingAllowed: boolean;
  consistencyRule: string; prohibitedStrategies: string; kycRequirements: string;
  challengePlans: PublicChallengePlan[]; bestFor: string[]; disclosures: string;
  createdAt: string; updatedAt: string;
};
export type PropFirmCatalogPage = {
  items: PublicPropFirm[]; total: number; page: number; pageSize: number;
  source: "ADMIN_PUBLISHED_CATALOG";
};

type Envelope<T> = { success: boolean; data: T; message?: string };

export async function getPropFirmCatalog(params: { page?: number; pageSize?: number; search?: string; market?: string } = {}): Promise<PropFirmCatalogPage> {
  const query = new URLSearchParams();
  query.set("page", String(params.page ?? 1));
  query.set("pageSize", String(params.pageSize ?? 24));
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.market && params.market !== "ALL") query.set("market", params.market);
  const response = await apiRequest<Envelope<PropFirmCatalogPage>>(`/user/prop-firms?${query.toString()}`);
  if (!response.success || !response.data) throw new Error(response.message || "Could not load prop firm catalog.");
  return response.data;
}
