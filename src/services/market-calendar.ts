import { api } from "@/services/api-client";

export type CalendarImpact = "HIGH" | "MEDIUM" | "LOW" | "HOLIDAY";
export type CalendarEvent = {
  id: string; currency: string; impact: CalendarImpact; title: string; eventAt: string;
  forecast: string; previous: string; actual: string; period: string;
  status: "RELEASED" | "UPCOMING" | "AWAITING"; origin: "PROVIDER" | "LIVE_FEED";
};
export type CalendarData = {
  events: CalendarEvent[]; total: number; generatedAt: string; currencies: string[];
  counts: { high: number; medium: number; low: number; holiday: number };
  nextHighImpact: CalendarEvent | null;
  source: { origin: "PROVIDER" | "LIVE_FEED" | "NONE"; providerEvents: number; liveFeedOk: boolean; providerSyncedAt: string | null };
};
export async function getEconomicCalendar(options: { from: Date; to: Date; impact?: CalendarImpact; currency?: string }) {
  const r = await api.get<{ success: boolean; data: CalendarData }>("/user/market-calendar", {
    params: { from: options.from.toISOString(), to: options.to.toISOString(), impact: options.impact, currency: options.currency || undefined }
  });
  return r.data.data;
}
