/* Shared currency helpers for every dashboard screen that shows prices. */
export type DisplayCurrency = "USD" | "INR" | "EUR" | "GBP" | "AED" | "JPY" | "CAD" | "AUD" | "CHF" | "CNY";
export type FxRates = { base: "USD"; rates: Record<string, number>; source?: string; updatedAt?: string };
export type TickerItem = {
  id: string; symbol: string; name: string; market: "FOREX" | "CRYPTO"; kind: "SINGLE" | "PAIR"; isCustom: boolean; priceUnit: string;
  baseCurrency?: string | null; quoteCurrency?: string | null;
  lastPrice: number | null; priceUpdatedAt?: string | null; freshness: "FRESH" | "STALE" | "NO_DATA";
  percentChange24h: number | null; spark: number[];
};

const CURRENCY_ALIASES: Record<string, string> = {
  EURO: "EUR", EUROS: "EUR", USDOLLAR: "USD", DOLLAR: "USD", USDOLLARS: "USD", UNITEDSTATESDOLLAR: "USD",
  POUND: "GBP", BRITISHPOUND: "GBP", POUNDSTERLING: "GBP", YEN: "JPY", JAPANESEYEN: "JPY", RUPEE: "INR", INDIANRUPEE: "INR",
  FRANC: "CHF", SWISSFRANC: "CHF", DIRHAM: "AED", YUAN: "CNY", RENMINBI: "CNY", CANADIANDOLLAR: "CAD", AUSTRALIANDOLLAR: "AUD",
  TETHER: "USDT", USDCOIN: "USDC", BAHAMASDOLLAR: "BSD", BAHAMIANDOLLAR: "BSD",
};
const USD_STABLES = new Set(["USDT", "USDC", "BUSD", "FDUSD", "TUSD", "DAI", "USDP"]);
let nameIndex: Map<string, string> | null = null;
function codeByName(compact: string): string | null {
  if (!nameIndex) {
    nameIndex = new Map();
    try {
      const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
      const names = new Intl.DisplayNames(["en"], { type: "currency" });
      for (const code of intl.supportedValuesOf?.("currency") ?? []) { const n = names.of(code); if (n) nameIndex.set(n.toUpperCase().replace(/[^A-Z0-9]/g, ""), code); }
    } catch { /* Intl currency names unavailable */ }
  }
  return nameIndex.get(compact) ?? null;
}
export function normalizeCurrency(value: string): string {
  const compact = String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const code = CURRENCY_ALIASES[compact] ?? (compact.length > 5 ? codeByName(compact) : null) ?? compact;
  return USD_STABLES.has(code) ? "USD" : code;
}
export function serverRate(fx: FxRates | null, fromValue: string, toValue: string): number | null {
  if (!fx) return null;
  const from = normalizeCurrency(fromValue), to = normalizeCurrency(toValue);
  if (from === to) return 1;
  const a = from === "USD" ? 1 : fx.rates[from];
  const b = to === "USD" ? 1 : fx.rates[to];
  if (!a || !b || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  return b / a;
}

type FxGraph = Map<string, { currency: string; rate: number }[]>;
export function buildFxGraph(items: TickerItem[]): FxGraph {
  const graph: FxGraph = new Map();
  const add = (from: string, to: string, rate: number) => {
    if (!from || !to || from === to || !Number.isFinite(rate) || rate <= 0) return;
    (graph.get(from) ?? graph.set(from, []).get(from)!).push({ currency: to, rate });
    (graph.get(to) ?? graph.set(to, []).get(to)!).push({ currency: from, rate: 1 / rate });
  };
  for (const item of items) {
    const price = item.lastPrice;
    if (price == null || price <= 0 || item.freshness !== "FRESH" || item.market !== "FOREX") continue;
    const tokens = item.symbol.toUpperCase().replace(/\s+/g, "").split("/").filter(Boolean);
    const base = tokens[0] || item.baseCurrency || item.symbol;
    const quote = tokens[1] || item.quoteCurrency || item.priceUnit || "USD";
    add(normalizeCurrency(base), normalizeCurrency(quote), price);
  }
  return graph;
}
export function graphRate(graph: FxGraph, fromValue: string, toValue: string): number | null {
  const from = normalizeCurrency(fromValue), to = normalizeCurrency(toValue);
  if (from === to) return 1;
  const queue = [{ currency: from, rate: 1 }];
  const seen = new Set([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    for (const edge of graph.get(cur.currency) ?? []) {
      if (seen.has(edge.currency)) continue;
      const rate = cur.rate * edge.rate;
      if (edge.currency === to) return Number.isFinite(rate) && rate > 0 ? rate : null;
      seen.add(edge.currency); queue.push({ currency: edge.currency, rate });
    }
  }
  return null;
}
export function formatNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: n < 10 ? 4 : 2, maximumFractionDigits: n < 10 ? 6 : 2 }).format(n);
}
