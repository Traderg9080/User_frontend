import { apiRequest } from "./api-client";

export type PublicBrokerAccountType = {
  id: string; name: string; minDeposit: string; spreadFrom: string;
  commissionPerLot: string; leverage: string; notes: string;
};
export type PublicBrokerRegulation = {
  id: string; authority: string; jurisdiction: string; licenseNumber: string;
  legalEntity: string; verificationUrl: string;
};
export type PublicBroker = {
  id: string; name: string; website: string; referralUrl: string; logoUrl: string;
  headquarters: string; foundedYear: string; description: string; bestFor: string[];
  markets: string[]; platforms: string[]; supportedCountries: string[]; restrictedCountries: string[];
  baseCurrencies: string[]; depositMethods: string[]; withdrawalMethods: string[];
  depositFee: string; withdrawalFee: string; inactivityFee: string; swapFee: string;
  executionModel: string; negativeBalanceProtection: boolean; segregatedFunds: boolean;
  demoAccount: boolean; islamicAccount: boolean; copyTrading: boolean;
  accountTypes: PublicBrokerAccountType[]; regulations: PublicBrokerRegulation[];
  supportChannels: string[]; supportHours: string; kycRequirements: string; disclosures: string;
  createdAt: string; updatedAt: string;
};
export type BrokerCatalogPage = {
  items: PublicBroker[]; total: number; page: number; pageSize: number;
  source: "ADMIN_PUBLISHED_CATALOG";
};

type Envelope<T> = { success: boolean; data: T; message?: string };

export async function getBrokerCatalog(params: { page?: number; pageSize?: number; search?: string; market?: string } = {}): Promise<BrokerCatalogPage> {
  const query = new URLSearchParams();
  query.set("page", String(params.page ?? 1));
  query.set("pageSize", String(params.pageSize ?? 24));
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.market && params.market !== "ALL") query.set("market", params.market);
  const response = await apiRequest<Envelope<BrokerCatalogPage>>(`/user/brokers?${query.toString()}`);
  if (!response.success || !response.data) throw new Error(response.message || "Could not load broker catalog.");
  return response.data;
}
