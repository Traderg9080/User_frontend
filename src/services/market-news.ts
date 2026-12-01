import { api } from "@/services/api-client";
export type MarketNewsItem = { id: string; category: "FOREX" | "CRYPTO"; title: string; description?: string | null; snippet?: string | null; url: string; imageUrl?: string | null; language?: string | null; publishedAt?: string | null; sourceDomain?: string | null; sentimentScore?: number | null; entities?: unknown; fetchedAt?: string };
export async function searchMarketNews(options: { query?: string; category?: "FOREX" | "CRYPTO"; limit?: number } = {}) {
  const r = await api.get<{ success: boolean; total: number; items: MarketNewsItem[] }>("/user/market-news", { params: { category: options.category, limit: options.limit ?? 50 } });
  const q = options.query?.trim().toLocaleLowerCase();
  const items = q ? r.data.items.filter(x => [x.title,x.description,x.snippet,x.sourceDomain,...(Array.isArray(x.entities)?x.entities.map(String):[])].filter(Boolean).join(" ").toLocaleLowerCase().includes(q)) : r.data.items;
  return { ...r.data, items, total: items.length };
}

export type LiveNewsItem = {
  id: string; category: "FOREX" | "CRYPTO"; title: string; summary: string; url: string; imageUrl: string | null;
  publishedAt: string | null; source: string; origin: "PROVIDER" | "LIVE_FEED";
  sentiment: number | null; tone: "BULLISH" | "BEARISH" | "NEUTRAL"; assets: string[];
};
export type LiveNewsData = {
  items: LiveNewsItem[]; total: number; generatedAt: string;
  sources: { name: string; count: number }[];
  pulse: { bullish: number; bearish: number; neutral: number; average: number | null };
  topAssets: { asset: string; count: number }[];
  feedStatus: { providerArticles: number; liveFeedArticles: number; liveFeedOk: boolean; providerSyncedAt: string | null };
};
export async function getLiveNews(options: { category?: "FOREX" | "CRYPTO"; q?: string; limit?: number } = {}) {
  const r = await api.get<{ success: boolean; data: LiveNewsData }>("/user/market-news/live", { params: { category: options.category, q: options.q || undefined, limit: options.limit ?? 40 } });
  return r.data.data;
}
