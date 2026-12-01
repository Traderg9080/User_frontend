"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Bell, BookmarkPlus, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Globe2, LineChart,
  Newspaper, Plus, Search, ShieldCheck, SlidersHorizontal, Sparkles, Star, X,
} from "lucide-react";
import { apiRequest } from "@/services/api-client";
import { FxPairExchangeRateChart, type PairChartInstrument } from "./fx-pair-exchange-rate-chart";

type Props = {
  watchlist: string[];
  alertsCount: number;
  onWatchlistChange: (next: string[] | ((previous: string[]) => string[])) => void;
  onNavigate: (page: string) => void;
  onAsk: (prompt: string, pair?: PairChartInstrument) => void;
  selectedCurrency: "USD" | "INR" | "EUR" | "GBP" | "AED" | "JPY" | "CAD" | "AUD" | "CHF" | "CNY";
};
type Instrument = {
  id: string; symbol: string; name: string; market: "FOREX" | "CRYPTO";
  baseCurrency?: string | null; quoteCurrency?: string | null;
  lastPrice: number | string | null; bid?: number | string | null; ask?: number | string | null;
  priceUpdatedAt?: string | null; freshness?: "FRESH" | "STALE" | "NO_DATA"; isCustom?: boolean;
};
type TickerItem = {
  id: string; symbol: string; name: string; market: "FOREX" | "CRYPTO"; kind: "SINGLE" | "PAIR"; isCustom: boolean; priceUnit: string;
  baseCurrency?: string | null; quoteCurrency?: string | null;
  lastPrice: number | null; priceUpdatedAt?: string | null; freshness: "FRESH" | "STALE" | "NO_DATA";
  percentChange24h: number | null; spark: number[];
};
type Leg = { error?: string; stale?: boolean; asset: string; role: "BASE" | "QUOTE"; unit: string; price: number | null; percentChange: number | null; points: number[]; source: string };
type HistoryPoint = { time: string; open: number; high: number; low: number; close: number };
type ApiEnvelope<T> = { success: boolean; data: T; message?: string; meta?: { latestPriceUpdate?: string | null } };

const periods = [{ label: "24H", value: "24h" }, { label: "7D", value: "7d" }, { label: "30D", value: "30d" }] as const;
type Period = typeof periods[number]["value"];
const numberValue = (value: number | string | null | undefined) => value == null ? null : Number(value);
const formatPrice = (value: number | string | null | undefined) => {
  const n = numberValue(value);
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: n < 10 ? 4 : 2, maximumFractionDigits: n < 10 ? 6 : 2 }).format(n);
};
const formatTime = (value?: string | null) => value ? new Date(value).toLocaleString() : "No price update";

function quoteCurrencyFor(item: { symbol: string; market: "FOREX" | "CRYPTO"; baseCurrency?: string | null; quoteCurrency?: string | null; priceUnit?: string }) {
  const symbol = item.symbol.toUpperCase().replace(/\s+/g, "");
  if (symbol.includes("/")) return symbol.split("/").filter(Boolean)[1] ?? (item.market === "FOREX" ? "USD" : "USDT");
  if (item.quoteCurrency) return item.quoteCurrency.toUpperCase();
  if (item.priceUnit) return item.priceUnit.toUpperCase();
  const suffix = ["USDT", "USDC", "BUSD", "FDUSD", "TUSD", "USD", "BTC", "ETH", "BNB"].find((code) => symbol.endsWith(code) && symbol.length > code.length);
  if (suffix) return suffix;
  return item.market === "FOREX" ? "USD" : "USDT";
}

type FxGraph = Map<string, { currency: string; rate: number }[]>;
function buildFxGraph(items: TickerItem[]): FxGraph {
  const graph: FxGraph = new Map();
  const add = (from: string, to: string, rate: number) => {
    if (!from || !to || from === to || !Number.isFinite(rate) || rate <= 0) return;
    const forward = graph.get(from) ?? [];
    forward.push({ currency: to, rate });
    graph.set(from, forward);
    const reverse = graph.get(to) ?? [];
    reverse.push({ currency: from, rate: 1 / rate });
    graph.set(to, reverse);
  };
  for (const item of items) {
    const price = numberValue(item.lastPrice);
    if (price == null || price <= 0 || item.freshness !== "FRESH") continue;
    const symbol = item.symbol.toUpperCase().replace(/\s+/g, "");
    if (item.market === "FOREX") {
      const tokens = symbol.split("/").filter(Boolean);
      const pairSuffix = ["USDT", "USDC", "BUSD", "FDUSD", "TUSD", "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "INR", "AED", "SGD", "HKD", "CNY"].find((code) => symbol.endsWith(code) && symbol.length > code.length);
      const base = (tokens[0] || item.baseCurrency || (pairSuffix ? symbol.slice(0, -pairSuffix.length) : symbol)).toUpperCase();
      const quote = (tokens[1] || item.quoteCurrency || pairSuffix || item.priceUnit || "USD").toUpperCase();
      add(normalizeCurrency(base), normalizeCurrency(quote), price);
    } else if (item.market === "CRYPTO" && item.kind === "SINGLE" && symbol === "USDT") {
      // Reuse the existing ticker's live USDT/USD reference price.
      add("USDT", "USD", price);
    }
  }
  return graph;
}
function fxRateBetween(graph: FxGraph, fromValue: string, toValue: string): number | null {
  const from = fromValue.toUpperCase();
  const to = toValue.toUpperCase();
  if (from === to) return 1;
  const queue: { currency: string; rate: number }[] = [{ currency: from, rate: 1 }];
  const visited = new Set<string>([from]);
  while (queue.length) {
    const current = queue.shift()!;
    for (const edge of graph.get(current.currency) ?? []) {
      if (visited.has(edge.currency)) continue;
      const rate = current.rate * edge.rate;
      if (edge.currency === to) return Number.isFinite(rate) && rate > 0 ? rate : null;
      visited.add(edge.currency);
      queue.push({ currency: edge.currency, rate });
    }
  }
  return null;
}


// ---- Currency conversion (display currency selector) ----
type FxRates = { base: "USD"; rates: Record<string, number>; source?: string; updatedAt?: string };
const CURRENCY_ALIASES: Record<string, string> = {
  EURO: "EUR", EUROS: "EUR", USDOLLAR: "USD", DOLLAR: "USD", USDOLLARS: "USD", UNITEDSTATESDOLLAR: "USD",
  POUND: "GBP", BRITISHPOUND: "GBP", POUNDSTERLING: "GBP", YEN: "JPY", JAPANESEYEN: "JPY", RUPEE: "INR", INDIANRUPEE: "INR",
  FRANC: "CHF", SWISSFRANC: "CHF", DIRHAM: "AED", YUAN: "CNY", RENMINBI: "CNY", CANADIANDOLLAR: "CAD", AUSTRALIANDOLLAR: "AUD",
  TETHER: "USDT", USDCOIN: "USDC", BAHAMASDOLLAR: "BSD", BAHAMIANDOLLAR: "BSD",
};
// Stablecoins are priced 1:1 with USD for display conversion.
const USD_STABLES = new Set(["USDT", "USDC", "BUSD", "FDUSD", "TUSD", "DAI", "USDP"]);
let currencyNameIndex: Map<string, string> | null = null;
function currencyCodeByName(compact: string): string | null {
  if (!currencyNameIndex) {
    currencyNameIndex = new Map();
    try {
      const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
      const names = new Intl.DisplayNames(["en"], { type: "currency" });
      for (const code of intl.supportedValuesOf?.("currency") ?? []) { const n = names.of(code); if (n) currencyNameIndex.set(n.toUpperCase().replace(/[^A-Z0-9]/g, ""), code); }
    } catch { /* Intl currency names unavailable */ }
  }
  return currencyNameIndex.get(compact) ?? null;
}
function normalizeCurrency(value: string): string {
  const raw = String(value ?? "").toUpperCase().trim();
  const compact = raw.replace(/[^A-Z0-9]/g, "");
  const code = CURRENCY_ALIASES[compact] ?? (compact.length > 5 ? currencyCodeByName(compact) : null) ?? compact;
  return USD_STABLES.has(code) ? "USD" : code;
}
function serverRate(fx: FxRates | null, fromValue: string, toValue: string): number | null {
  if (!fx) return null;
  const from = normalizeCurrency(fromValue), to = normalizeCurrency(toValue);
  if (from === to) return 1;
  const a = from === "USD" ? 1 : fx.rates[from];
  const b = to === "USD" ? 1 : fx.rates[to];
  if (!a || !b || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  return b / a; // rates are "units per 1 USD"
}

const marketLabels = { ALL: "All markets (Forex + Crypto)", FOREX: "Forex markets", CRYPTO: "Cryptocurrency markets" } as const;
const instrumentLabels = { ALL: "All instruments", FOREX: "Forex instruments", CRYPTO: "Crypto instruments" } as const;
const assetCodes = (item: { symbol: string; baseCurrency?: string | null; quoteCurrency?: string | null }) => {
  const sym = item.symbol.toUpperCase().replace(/\s+/g, "");
  if (sym.includes("/")) return sym.split("/").filter(Boolean);
  const parts = [item.baseCurrency, item.quoteCurrency].filter(Boolean).map((x) => String(x).toUpperCase());
  return parts.length ? parts : [sym.replace(/[^A-Z0-9]/g, "")];
};
const sourceLabels: Record<string, string> = { BINANCE_DERIVED: "Binance live candles (USDT from USDC/USDT)", BINANCE: "Binance live candles", FIXED: "Reference asset (fixed at 1)", STORED: "Stored provider samples", TWELVEDATA: "Twelve Data live candles", FX_DERIVED: "Live FX rate history (Twelve Data / Yahoo)", YAHOO: "Yahoo Finance live candles", DERIVED_LATEST: "Derived from the latest pair rate (provider has no history for this asset)" };
const categoryName = (market: Instrument["market"]) => market === "FOREX" ? "Forex" : "Crypto";

function Change({ value }: { value: number | null }) {
  if (value == null || !Number.isFinite(value)) return <span className="finance-change">—</span>;
  return <span className={`finance-change ${value >= 0 ? "is-up" : "is-down"}`}>
    {value >= 0 ? <ArrowUpRight size={13}/> : <ArrowDownRight size={13}/>}
    {`${value >= 0 ? "+" : ""}${value.toFixed(2)}%`}
  </span>;
}
function Sparkline({ points, rising, large = false }: { points: number[]; rising: boolean; large?: boolean }) {
  if (points.length < 2) return <div className={`finance-no-chart ${large ? "is-large" : ""}`} role="status"><LineChart size={18}/><span>Historical price history is not available for this period.</span></div>;
  const color = rising ? "#42ad98" : "#d47c80";
  const min = Math.min(...points), max = Math.max(...points), spread = max - min || 1;
  const width = 600, height = large ? 244 : 74, pad = large ? 13 : 5;
  const coords = points.map((v, i) => ({ x: pad + i * (width - pad * 2) / (points.length - 1), y: height - pad - ((v - min) / spread) * (height - pad * 2) }));
  const line = coords.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return <svg className={`finance-sparkline ${large ? "is-large" : ""}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Historical market prices">
    {large && [0.2, 0.45, 0.7, 0.95].map((v) => <line key={v} x1="0" x2={width} y1={height * v} y2={height * v} stroke="currentColor" strokeDasharray="3 7" strokeWidth=".8" opacity=".22"/>)}
    <path d={`${line} L ${coords[coords.length - 1].x} ${height} L ${coords[0].x} ${height} Z`} fill={color} opacity=".09"/>
    <path d={line} stroke={color} strokeWidth={large ? 2.6 : 2.1} strokeLinecap="round" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke"/>
  </svg>;
}
function TickerSpark({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return <svg className="finance-ticker-spark" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="120" y1="18" y2="18" stroke="currentColor" strokeDasharray="3 4" opacity=".3"/></svg>;
  const min = Math.min(...points), max = Math.max(...points), spread = max - min || 1;
  const d = points.map((v, i) => `${i ? "L" : "M"}${(i * 120 / (points.length - 1)).toFixed(1)} ${(32 - ((v - min) / spread) * 28).toFixed(1)}`).join(" ");
  return <svg className="finance-ticker-spark" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true"><path d={d} fill="none" stroke={up ? "#42ad98" : "#d47c80"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/></svg>;
}
function AssetGlyph({ instrument }: { instrument: Instrument }) {
  const symbol = instrument.market === "CRYPTO" ? (instrument.baseCurrency || instrument.symbol.replace(/USDT$|USD$|BTC$/i, "")) : (instrument.baseCurrency || instrument.symbol.slice(0, 3));
  return <span className={`finance-asset-glyph finance-glyph-${categoryName(instrument.market).toLowerCase()}`} aria-hidden="true">{symbol.slice(0, 1).toUpperCase()}</span>;
}


type OverviewPollOption = { id: string; label: string; votes?: number; imageData?: string | null; image_data?: string | null };
type OverviewPoll = {
  id: string; question: string; description?: string; category?: string;
  status?: string; createdAt?: string | null; endsAt?: string | null;
  totalVotes?: number; options?: OverviewPollOption[]; hasVoted?: boolean;
  bannerImage?: string | null; banner_image?: string | null; coverImage?: string | null;
  icon?: string | null; themeColor?: string | null; theme_color?: string | null;
};
type OverviewPollsEnvelope = { success?: boolean; data?: { polls?: OverviewPoll[] }; polls?: OverviewPoll[] };

function OverviewPollsWidget({ onOpen }: { onOpen: () => void }) {
  const [polls, setPolls] = useState<OverviewPoll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<OverviewPollsEnvelope>("/user/polls")
      .then((response) => {
        if (!active) return;
        const rows = response.data?.polls ?? response.polls ?? [];
        const ordered = [...rows].filter((poll) => poll.status === "ACTIVE" || !poll.status)
          .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
          .slice(0, 10);
        setPolls(ordered);
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Polls are temporarily unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const scroll = (direction: number) => trackRef.current?.scrollBy({ left: direction * (trackRef.current.clientWidth * 0.82), behavior: "smooth" });
  const isNew = (createdAt?: string | null) => {
    if (!createdAt) return false;
    const timestamp = new Date(createdAt).getTime();
    return Number.isFinite(timestamp) && Date.now() - timestamp <= 7 * 24 * 60 * 60 * 1000;
  };

  return (
    <section className="finance-panel finance-overview-polls" aria-label="Community polls">
      <div className="finance-overview-polls-head">
        <div>
          <span className="finance-kicker">COMMUNITY / HAVE YOUR SAY</span>
          <h2>Polls &amp; Voting <span className="finance-polls-live-dot" aria-hidden="true" /></h2>
          <p>Fresh questions from the Trader Bridge community</p>
        </div>
        <div className="finance-overview-polls-actions">
          <span className="finance-polls-count">{polls.length} of 10</span>
          <button type="button" aria-label="Previous polls" onClick={() => scroll(-1)}><ChevronLeft size={17}/></button>
          <button type="button" aria-label="Next polls" onClick={() => scroll(1)}><ChevronRight size={17}/></button>
          <button type="button" className="finance-polls-view-all" onClick={onOpen}>View all <ArrowUpRight size={14}/></button>
        </div>
      </div>
      {loading ? <div className="finance-polls-loading">Loading the latest community polls…</div> :
        error ? <div className="finance-polls-loading">{error}</div> :
        polls.length ? (
          <div className="finance-overview-polls-track" ref={trackRef}>
            {polls.map((poll) => (
              <button type="button" className="finance-overview-poll-card" key={poll.id} onClick={onOpen}>
                <span className="finance-overview-poll-meta">
                  <span className="finance-overview-poll-category">{poll.category || "Community"}</span>
                  {isNew(poll.createdAt) && <span className="finance-overview-poll-new">NEW</span>}
                </span>
                {(poll.bannerImage || poll.banner_image || poll.coverImage || poll.options?.some((option) => option.imageData || option.image_data)) && (
                  <span className="finance-overview-poll-media">
                    <img
                      src={(poll.bannerImage || poll.banner_image || poll.coverImage || poll.options?.find((option) => option.imageData || option.image_data)?.imageData || poll.options?.find((option) => option.image_data)?.image_data) ?? ""}
                      alt=""
                      loading="lazy"
                    />
                    {poll.icon && <span className="finance-overview-poll-media-icon">{poll.icon}</span>}
                  </span>
                )}
                <strong>{poll.question}</strong>
                {poll.description && <span className="finance-overview-poll-description">{poll.description}</span>}
                {poll.options?.some((option) => option.imageData || option.image_data) && (
                  <span className="finance-overview-poll-option-media">
                    {poll.options.filter((option) => option.imageData || option.image_data).slice(0, 3).map((option) => (
                      <span key={option.id} title={option.label}>
                        <img src={(option.imageData || option.image_data) ?? ""} alt={option.label} loading="lazy" />
                      </span>
                    ))}
                  </span>
                )}
                <span className="finance-overview-poll-footer">
                  <span>{poll.totalVotes ?? 0} {(poll.totalVotes ?? 0) === 1 ? "vote" : "votes"}</span>
                  <span>{poll.hasVoted ? "Voted" : "Cast your vote"} <ArrowRight size={13}/></span>
                </span>
              </button>
            ))}
          </div>
        ) : <div className="finance-polls-loading">No active polls right now. New community polls will appear here.</div>}
      <div className="finance-overview-polls-bottom">
        <span>Showing the 10 newest active polls</span>
        <button type="button" onClick={onOpen}>Open Polls &amp; Voting <ArrowRight size={14}/></button>
      </div>
    </section>
  );
}

export function FinanceOverview({ watchlist, alertsCount, onWatchlistChange, onNavigate, onAsk, selectedCurrency }: Props) {
  const [market, setMarket] = useState<"ALL" | "FOREX" | "CRYPTO">("ALL");
  const [search, setSearch] = useState("");
  const [question, setQuestion] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [personalWatchlist, setPersonalWatchlist] = useState<Instrument[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [period, setPeriod] = useState<Period>("24h");
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [customSymbol, setCustomSymbol] = useState("");
  const [customMarket, setCustomMarket] = useState<"FOREX" | "CRYPTO">("FOREX");
  const [customAdding, setCustomAdding] = useState(false);
  const [customMessage, setCustomMessage] = useState("");
  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [tickerLoaded, setTickerLoaded] = useState(false);
  const [tickerAt, setTickerAt] = useState<Date | null>(null);
  const [tickerMeta, setTickerMeta] = useState<{ generatedAt?: string | Date; refreshEveryMs?: number; source?: string } | null>(null);
  const [tickerError, setTickerError] = useState("");
  const [fxError, setFxError] = useState("");
  const [feedRefreshing, setFeedRefreshing] = useState(false);
  const tickerScrollRef = useRef<HTMLDivElement | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [chartSource, setChartSource] = useState("");
  const [chartError, setChartError] = useState("");
  const [legs, setLegs] = useState<Leg[]>([]);
  const [livePoints, setLivePoints] = useState<Record<string, { t: number; p: number }[]>>({});
  const [fxRates, setFxRates] = useState<FxRates | null>(null);
  const [chartCurrency, setChartCurrency] = useState("");

  const loadOverview = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const [overview, saved] = await Promise.all([
        apiRequest<ApiEnvelope<{ instruments: Instrument[]; meta?: { latestPriceUpdate?: string | null } }>>("/user/market-data/overview"),
        apiRequest<ApiEnvelope<Instrument[]>>("/user/market-data/watchlist"),
      ]);
      const rows = overview.data?.instruments ?? [];
      setInstruments(rows.filter((item) => item.market === "FOREX" || item.market === "CRYPTO"));
      setPersonalWatchlist(saved.data ?? []);
      setLastUpdated(overview.data?.meta?.latestPriceUpdate ?? null);
      setSelectedId((current) => current || rows[0]?.id || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load market data.");
    } finally { if (!quiet) setLoading(false); }
  }, []);

  const tickerBusy = useRef(false);
  const loadTicker = useCallback(async () => {
    if (tickerBusy.current) return;
    tickerBusy.current = true;
    try {
      const res = await apiRequest<ApiEnvelope<{ items: TickerItem[]; meta?: { generatedAt?: string | Date; refreshEveryMs?: number; source?: string } }>>(`/user/market-data/ticker?currency=${encodeURIComponent(selectedCurrency)}`);
      const items = res.data?.items ?? [];
      setTicker(items); setTickerAt(new Date()); setTickerMeta(res.data?.meta ?? null); setTickerError("");
      setLivePoints((previous) => {
        const next = { ...previous };
        for (const item of items) {
          if (item.lastPrice == null) continue;
          const t = item.priceUpdatedAt ? new Date(item.priceUpdatedAt).getTime() : Date.now();
          const list = next[item.id] ?? [];
          if (list.length && list[list.length - 1].t === t) continue; // no new provider sample yet
          next[item.id] = [...list, { t, p: item.lastPrice }].slice(-400);
        }
        return next;
      });
    } catch (cause) {
      // Keep the last successful quotes visible, but expose the provider/API failure in Data Status.
      setTickerError(cause instanceof Error ? cause.message : "Market ticker request failed.");
    }
    finally { tickerBusy.current = false; setTickerLoaded(true); }
  }, [selectedCurrency]);

  const loadFxRates = useCallback(async () => {
    try {
      const res = await apiRequest<ApiEnvelope<FxRates>>("/user/market-data/fx-rates");
      if (res.data?.rates) { setFxRates(res.data); setFxError(""); }
      else setFxError("The FX rates endpoint returned no rates.");
    } catch (cause) {
      setFxError(cause instanceof Error ? cause.message : "FX rates request failed.");
    }
  }, []);

  const refreshMarketFeed = useCallback(async () => {
    setFeedRefreshing(true);
    try {
      await Promise.allSettled([loadOverview(true), loadTicker(), loadFxRates()]);
    } finally { setFeedRefreshing(false); }
  }, [loadOverview, loadTicker, loadFxRates]);

  const searchInstruments = useCallback(async () => {
    setSearching(true);
    try {
      const query = new URLSearchParams({ limit: "100" });
      if (search.trim()) query.set("q", search.trim());
      const result = await apiRequest<ApiEnvelope<Instrument[]>>(`/user/market-data/instruments?${query.toString()}`);
      setInstruments(result.data ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : "Instrument search failed."); }
    finally { setSearching(false); }
  }, [search]);

  useEffect(() => { void loadOverview(); }, [loadOverview]);
  useEffect(() => {
    void loadFxRates();
    const timer = window.setInterval(() => { void loadFxRates(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [loadFxRates]);
  useEffect(() => {
    void loadTicker();
    const timer = window.setInterval(() => { if (!document.hidden) void loadTicker(); }, 5_000);
    const onVisible = () => { if (!document.hidden) void loadTicker(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [loadTicker]);
  useEffect(() => {
    const timer = window.setInterval(() => { void loadOverview(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [loadOverview]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void searchInstruments(); }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInstruments]);

  const feedStats = useMemo(() => {
    const live = ticker.filter((item) => item.lastPrice != null && item.freshness === "FRESH").length;
    const delayed = ticker.filter((item) => item.lastPrice != null && item.freshness === "STALE").length;
    const unavailable = ticker.filter((item) => item.lastPrice == null || item.freshness === "NO_DATA").length;
    return { total: ticker.length, live, delayed, unavailable };
  }, [ticker]);
  const latestProviderQuoteAt = useMemo(() => {
    const stamps = ticker.map((item) => item.priceUpdatedAt ? new Date(item.priceUpdatedAt).getTime() : 0).filter((value) => Number.isFinite(value) && value > 0);
    return stamps.length ? new Date(Math.max(...stamps)) : null;
  }, [ticker]);
  const feedStatus = !tickerLoaded ? "CONNECTING" : tickerError ? "DEGRADED" : !feedStats.total || feedStats.live + feedStats.delayed === 0 ? "NO DATA" : feedStats.delayed || feedStats.unavailable ? "PARTIAL" : "LIVE";

  const liveSelected = ticker.find((item) => item.id === selectedId) ?? null;
  const selected: Instrument | null = (liveSelected as unknown as Instrument | null) ?? instruments.find((item) => item.id === selectedId) ?? personalWatchlist.find((item) => item.id === selectedId) ?? null;
  const selectedPrice = numberValue(liveSelected?.lastPrice ?? selected?.lastPrice);
  const currencyGraph = useMemo(() => buildFxGraph(ticker), [ticker]);
  const displayAmount = (value: number | string | null | undefined, sourceCurrency: string) => {
    const numeric = numberValue(value);
    const source = normalizeCurrency(sourceCurrency);
    if (numeric == null || !Number.isFinite(numeric)) return { amount: "—", unit: selectedCurrency };
    // 1) server FX table (all currencies, live), 2) fallback: rates derived from the ticker pairs.
    const rate = serverRate(fxRates, source, selectedCurrency) ?? fxRateBetween(currencyGraph, source, selectedCurrency);
    if (rate == null) return { amount: formatPrice(numeric), unit: `${source} · FX unavailable` };
    return { amount: formatPrice(numeric * rate), unit: selectedCurrency };
  };
  const livePointsForSelected = livePoints[selectedId] ?? [];
  const unit = liveSelected?.priceUnit ?? (selected ? quoteCurrencyFor(selected) : "USD");
  // History arrives already priced in the selected currency (real FX history); the live tail is converted with the latest rate.
  const rateFor = (from: string) => serverRate(fxRates, from, selectedCurrency) ?? fxRateBetween(currencyGraph, normalizeCurrency(from), selectedCurrency) ?? 1;
  const chartPoints = useMemo(() => {
    const histRate = rateFor(chartCurrency || unit);
    const tailRate = rateFor(unit);
    const base = history.map((point) => point.close * histRate);
    const lastHistoryTime = history.length ? new Date(history[history.length - 1].time).getTime() : 0;
    const tail = livePointsForSelected.filter((point) => point.t > lastHistoryTime).map((point) => point.p * tailRate);
    const live = period === "24h" ? tail : tail.slice(-1);
    // Align the last candle with the live headline price (small gaps only) so the chart never jumps at the end.
    const merged = [...base, ...live];
    const headline = numberValue(liveSelected?.lastPrice);
    if (merged.length > 1 && headline && tailRate) {
      const target = headline * tailRate, end = merged[merged.length - 1];
      const ratio = end ? target / end : 1;
      if (ratio > 0.98 && ratio < 1.02 && Math.abs(ratio - 1) > 1e-9) return merged.map((v, i) => i === merged.length - 1 ? target : v);
    }
    return merged;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, livePointsForSelected, period, chartCurrency, unit, selectedCurrency, fxRates, currencyGraph]);
  const selectedChange = chartPoints.length > 1 && chartPoints[0] !== 0 ? ((chartPoints[chartPoints.length - 1] - chartPoints[0]) / chartPoints[0]) * 100 : null;
  const selectedAmount = displayAmount(selectedPrice, unit);
  const selectedMarket = liveSelected?.market;
  const isPair = liveSelected?.kind === "PAIR";
  const selectedPairContext: PairChartInstrument | undefined = isPair && liveSelected ? {
    id: liveSelected.id,
    symbol: liveSelected.symbol,
    market: liveSelected.market,
    kind: "PAIR",
    baseCurrency: liveSelected.baseCurrency,
    quoteCurrency: liveSelected.quoteCurrency,
    lastPrice: liveSelected.lastPrice,
    priceUpdatedAt: liveSelected.priceUpdatedAt,
  } : undefined;
  const chartLow = chartPoints.length ? Math.min(...chartPoints) : null;
  const chartHigh = chartPoints.length ? Math.max(...chartPoints) : null;
  const rateBase = liveSelected?.baseCurrency || liveSelected?.symbol.toUpperCase().split("/")[0] || liveSelected?.symbol.toUpperCase() || "";
  const rateLine = liveSelected && liveSelected.market === "FOREX" && liveSelected.kind === "SINGLE" && selectedPrice != null && selectedPrice > 0
    ? `1 ${rateBase} = ${selectedAmount.amount} ${selectedAmount.unit}` : "";
  // Related markets: every other instrument that shares an asset with the selected one (e.g. USDT -> ETH/USDT).
  const relatedMarkets = useMemo(() => {
    if (!liveSelected) return [] as TickerItem[];
    const mine = assetCodes(liveSelected);
    return ticker.filter((item) => item.id !== liveSelected.id && assetCodes(item).some((code) => mine.includes(code)));
  }, [ticker, liveSelected]);
  const visibleInstruments = useMemo(() => instruments.filter((item) =>
    !search.trim() || `${item.name} ${item.symbol} ${item.baseCurrency ?? ""} ${item.quoteCurrency ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())
    && (market === "ALL" || item.market === market)
  ), [instruments, search, market]);
  // Every Admin-listed single and pair as-is (no splitting, no market filter), plus the user's own symbols.
  const tickerCards = useMemo(() => market === "ALL" ? ticker : ticker.filter((item) => item.market === market), [ticker, market]);
  // Default selection: first live card, so the chart is never empty.
  useEffect(() => { if (tickerCards.length && !tickerCards.some((card) => card.id === selectedId)) setSelectedId(tickerCards[0].id); }, [selectedId, tickerCards]);

  useEffect(() => {
    if (!selectedId) { setHistory([]); return; }
    let active = true;
    const load = (silent: boolean) => {
      if (!silent) { setHistoryLoading(true); setHistory([]); }
      apiRequest<ApiEnvelope<{ points: HistoryPoint[]; source?: string; providerError?: string; currency?: string }>>(`/user/market-data/chart/${encodeURIComponent(selectedId)}?range=${period}&currency=${encodeURIComponent(selectedCurrency)}`)
        .then((result) => { if (active) { setHistory(result.data?.points ?? []); setChartCurrency(result.data?.currency ?? ""); setChartSource(result.data?.source ?? ""); setChartError(result.data?.providerError ?? ""); } })
        .catch(() => { if (active && !silent) setHistory([]); })
        .finally(() => { if (active && !silent) setHistoryLoading(false); });
    };
    load(false);
    const timer = window.setInterval(() => load(true), selectedMarket === "CRYPTO" ? 15_000 : 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [selectedId, period, selectedMarket, selectedCurrency]);

  useEffect(() => {
    if (!selectedId || liveSelected?.kind !== "PAIR") { setLegs([]); return; }
    let active = true;
    const load = () => apiRequest<ApiEnvelope<{ legs: Leg[] }>>(`/user/market-data/breakdown/${encodeURIComponent(selectedId)}?range=${period}&currency=${encodeURIComponent(selectedCurrency)}`)
      .then((result) => { if (active) setLegs(result.data?.legs ?? []); })
      .catch(() => { if (active) setLegs([]); });
    void load();
    const timer = window.setInterval(() => void load(), selectedMarket === "CRYPTO" ? 15_000 : 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [selectedId, period, liveSelected?.kind, selectedMarket, selectedCurrency]);

  async function toggleWatchlist(instrument: Instrument) {
    const exists = personalWatchlist.some((item) => item.id === instrument.id);
    try {
      if (exists) {
        if (instrument.isCustom) {
          await apiRequest(`/user/market-data/custom-instruments/${encodeURIComponent(instrument.id)}`, { method: "DELETE" });
        } else {
          await apiRequest(`/user/market-data/watchlist/${encodeURIComponent(instrument.id)}`, { method: "DELETE" });
        }
        setPersonalWatchlist((items) => items.filter((item) => item.id !== instrument.id));
        onWatchlistChange((previous) => previous.filter((symbol) => symbol !== instrument.symbol));
      } else {
        const result = await apiRequest<ApiEnvelope<Instrument[]>>("/user/market-data/watchlist", { method: "POST", body: JSON.stringify({ instrumentId: instrument.id }) });
        setPersonalWatchlist(result.data ?? []);
        onWatchlistChange((previous) => previous.includes(instrument.symbol) ? previous : [...previous, instrument.symbol]);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update your watchlist."); }
  }
  async function addCustomInstrument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customSymbol.trim()) return;
    setCustomAdding(true); setCustomMessage(""); setError("");
    try {
      const result = await apiRequest<ApiEnvelope<Instrument>>("/user/market-data/custom-instruments", {
        method: "POST",
        body: JSON.stringify({ symbol: customSymbol.trim(), market: customMarket })
      });
      const item = { ...result.data, isCustom: true };
      setPersonalWatchlist((items) => [item, ...items.filter((entry) => entry.id !== item.id)]);
      setSelectedId(item.id);
      setCustomSymbol(""); void loadTicker();
      setCustomMessage(`${item.symbol} was validated and added to your personal markets.`);
      onWatchlistChange((previous) => previous.includes(item.symbol) ? previous : [...previous, item.symbol]);
    } catch (e) {
      setCustomMessage(e instanceof Error ? e.message : "Could not validate this instrument with the configured provider.");
    } finally { setCustomAdding(false); }
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (question.trim().length >= 3) onAsk(question.trim(), selectedPairContext);
  }
  function openInstrument(instrument: Instrument) {
    setSelectedId(instrument.id);
    document.getElementById("finance-featured-chart")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return <div className="finance-overview" aria-label="Trader Bridge market overview">
    <div className="finance-heading-bar">
      <div className="finance-heading-copy"><div className="finance-eyebrow"><span className="finance-eyebrow-mark"/>TRADER WORLD / MARKET INTELLIGENCE</div><h1>Finance <span className="finance-heading-muted">Overview</span></h1><p>Live Forex and cryptocurrency markets, research and watchlists.</p></div>
      <div className="finance-heading-actions"><span className="finance-demo-pill"><span/> DATABASE MARKET FEED</span><button className="finance-outline-button" type="button" onClick={() => onNavigate("Alerts")}><Bell size={15}/> Price alerts <span className="finance-notification-count">{alertsCount}</span></button></div>
    </div>
    <div className="finance-market-nav">
      <div className="finance-region-wrapper"><button type="button" aria-expanded={pickerOpen} className="finance-region-toggle" onClick={() => setPickerOpen(!pickerOpen)}><Globe2 size={15}/>{marketLabels[market]}<ChevronDown size={14}/></button>
        {pickerOpen && <div className="finance-region-popover" role="group" aria-label="Choose market">{(["ALL", "FOREX", "CRYPTO"] as const).map((value) => <button type="button" key={value} onClick={() => { setMarket(value); if (value !== "ALL") setCustomMarket(value); setPickerOpen(false); }}><span>{marketLabels[value]}</span>{market === value && <Check size={14}/>}</button>)}</div>}
      </div>
      <div className="finance-nav-divider"/><div className="finance-nav-tabs"><span>{instrumentLabels[market]}</span></div>
    </div>
    <section className="finance-user-ticker" aria-label="Live market ticker">
      <div className="finance-user-ticker-heading">
        <div><strong>Live markets</strong><span>Singles and pairs added by Admin + your own symbols</span></div>
        <div className="finance-ticker-meta"><span className="finance-ticker-live"><i/> {tickerAt ? `Live · ${tickerAt.toLocaleTimeString()}` : "Connecting…"}</span>
          <button type="button" className="finance-ticker-add-toggle" aria-expanded={addOpen} onClick={() => setAddOpen(!addOpen)}>{addOpen ? <X size={14}/> : <Plus size={14}/>} {addOpen ? "Close" : "Add symbol"}</button></div>
      </div>
      {addOpen && <form className="finance-ticker-add-form" onSubmit={addCustomInstrument}>
        <select aria-label="Choose personal market type" value={customMarket} onChange={(event) => setCustomMarket(event.target.value as "FOREX" | "CRYPTO")}>
          <option value="FOREX">Forex pair</option>
          <option value="CRYPTO">Crypto asset or pair</option>
        </select>
        <label className="sr-only" htmlFor="finance-ticker-custom-symbol">Search or add a symbol</label>
        <input id="finance-ticker-custom-symbol" value={customSymbol} onChange={(event) => setCustomSymbol(event.target.value)} placeholder={customMarket === "FOREX" ? "Add pair, e.g. EURUSD or EUR/USD" : "Add coin or pair, e.g. BTC, ETH, BTCUSDT"} maxLength={30}/>
        <button type="submit" disabled={customAdding || !customSymbol.trim()}><Plus size={15}/>{customAdding ? "Validating…" : "Add to my ticker"}</button>
      </form>}
      {customMessage && <p className="finance-custom-market-message" role="status">{customMessage}</p>}
      <div className="finance-ticker-carousel" aria-label="Scroll through live markets">
        <button type="button" className="finance-ticker-arrow" aria-label="Scroll to previous markets" aria-controls="finance-live-market-cards" onClick={() => tickerScrollRef.current?.scrollBy({ left: -520, behavior: "smooth" })}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <div className="finance-user-ticker-list" id="finance-live-market-cards" ref={tickerScrollRef}>
        {tickerCards.length ? tickerCards.map((card) => {
          const up = (card.percentChange24h ?? 0) >= 0;
          const priceView = displayAmount(card.lastPrice, card.priceUnit);
          return <button type="button" key={card.id} className={`finance-user-ticker-card ${card.id === selectedId ? "is-selected-card" : ""} ${card.freshness !== "FRESH" ? "is-stale-card" : ""}`} onClick={() => openInstrument(card as unknown as Instrument)} aria-pressed={card.id === selectedId}>
            <span className="finance-tk-top"><span className="finance-tk-name"><strong>{card.name || card.symbol}</strong><small>{card.symbol} · {card.kind === "PAIR" ? "Pair" : "Single"} · in {priceView.unit}{card.isCustom ? " · Mine" : ""}</small></span><Change value={card.percentChange24h}/></span>
            <span className="finance-tk-body"><b>{priceView.amount}</b><TickerSpark points={card.spark} up={up}/></span>
            {card.freshness !== "FRESH" && <em className="finance-tk-flag">{card.freshness === "STALE" ? "Delayed price" : "No price yet"}</em>}
          </button>;
        }) : <div className="finance-ticker-empty">{!tickerLoaded ? "Loading live markets…" : "No instruments have been added by Admin yet. Use “Add symbol” to add your own."}</div>}
      </div>
      <button type="button" className="finance-ticker-arrow" aria-label="Scroll to next markets" aria-controls="finance-live-market-cards" onClick={() => tickerScrollRef.current?.scrollBy({ left: 520, behavior: "smooth" })}>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
    </section>
    {error && <div className="finance-panel" role="alert"><span>{error}</span><button type="button" onClick={() => { setError(""); void loadOverview(); }}>Retry</button></div>}
    <div className="finance-columns">
      <div className="finance-primary-column">
        <section className="finance-panel finance-ask-panel"><div className="finance-ask-copy"><span className="finance-ask-spark"><Sparkles size={18}/></span><div><h2>Ask Trader Bridge</h2><p>Get context, explore an instrument, or research a trading idea.</p></div></div><form className="finance-ask-form" onSubmit={submitQuestion}><Search size={19}/><label className="sr-only" htmlFor="finance-question">Ask a finance question</label><input id="finance-question" value={question} maxLength={2000} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about Forex, crypto, market movements..."/><button type="submit" disabled={question.trim().length < 3} aria-label="Ask Trader Bridge"><ArrowRight size={18}/></button></form></section>
        <OverviewPollsWidget onOpen={() => onNavigate("Polls & Voting")} />
        <section className="finance-panel finance-chart-panel" id="finance-featured-chart">
          <div className="finance-panel-header"><div><span className="finance-kicker">MARKET DETAIL</span><h2>Market performance</h2></div><button type="button" className="finance-text-link" onClick={() => onNavigate("Chart & Strategy AI")}>Analyze with AI <ArrowUpRight size={15}/></button></div>
          {selected ? <>
            <div className="finance-selected-market"><div className="finance-selected-title"><AssetGlyph instrument={selected}/><div><strong>{selected.name}</strong><span>{selected.symbol} · {categoryName(selected.market)}</span></div></div><button className={`finance-save-asset ${personalWatchlist.some((item) => item.id === selected.id) ? "is-saved" : ""}`} type="button" onClick={() => void toggleWatchlist(selected)} aria-label="Toggle watchlist"><Star size={17} fill={personalWatchlist.some((item) => item.id === selected.id) ? "currentColor" : "none"}/></button></div>
            <div className="finance-quote-row"><div className="finance-large-quote">{selectedAmount.amount}<small className="finance-unit">{selectedAmount.unit}</small></div><span className="finance-demo-caption">{rateLine && <span className="finance-rate-line">{rateLine}</span>}<span className="finance-ticker-live"><i/> {(liveSelected ?? selected).freshness === "FRESH" ? "LIVE" : (liveSelected ?? selected).freshness === "STALE" ? "Delayed" : "No price"}</span></span></div>
            <div className="finance-chart-periods">{periods.map((item) => <button type="button" key={item.value} className={period === item.value ? "is-active" : ""} onClick={() => setPeriod(item.value)}>{item.label}</button>)}</div>
            {liveSelected?.kind === "PAIR" && <div className="finance-breakdown">
              <div className="finance-breakdown-head"><strong>Pair breakdown · {selected.symbol}</strong><span>Two live charts, one for each side of the pair</span></div>
              <div className="finance-breakdown-grid">{legs.length ? legs.map((leg) => {
                const legPrice = displayAmount(leg.price, leg.unit);
                const legLow = displayAmount(leg.points.length ? Math.min(...leg.points) : null, leg.unit);
                const legHigh = displayAmount(leg.points.length ? Math.max(...leg.points) : null, leg.unit);
                const legOne = displayAmount(1, leg.unit);
                return <div className="finance-leg-card" key={leg.role + leg.asset}>
                  <div className="finance-leg-top"><span><strong>{leg.asset}</strong><small>{leg.role === "BASE" ? "Base asset" : "Quote asset"} · in {legPrice.unit}</small></span><Change value={leg.percentChange}/></div>
                  <b className="finance-leg-price">{legPrice.amount}</b>
                  {leg.source === "FIXED"
                    ? <div className="finance-reference-note"><strong>{leg.asset} is a reference currency</strong><span>1 {leg.unit} is shown as {legOne.amount} {legOne.unit}; there is nothing to chart.</span></div>
                    : leg.points.length > 1
                      ? <><Sparkline points={leg.points} rising={(leg.percentChange ?? 0) >= 0}/><div className="finance-leg-range"><span>Low {legLow.amount}</span><span>High {legHigh.amount}</span></div></>
                      : <div className="finance-reference-note"><strong>No chart data for {leg.asset}</strong><span>{leg.error || "The provider returned no data for this asset."}</span></div>}
                  <small className="finance-leg-source">{sourceLabels[leg.source] ?? (leg.source === "NONE" ? "Provider has no data for this asset" : leg.source)}</small>
                </div>;
              }) : <p className="finance-chart-loading">Loading both sides of the pair…</p>}</div>
            </div>}
            {selectedPairContext && <FxPairExchangeRateChart instrument={selectedPairContext} range={period} showRangeControls={false} />}
            {!isPair && (chartSource === "FIXED" && normalizeCurrency(unit) === normalizeCurrency(selectedCurrency)
              ? <div className="finance-reference-note"><strong>{liveSelected?.symbol} is a reference currency</strong><span>1 {unit} is shown as {displayAmount(1, unit).amount} {displayAmount(1, unit).unit}; there is no price movement to chart. Use the related markets below to see its live rates.</span></div>
              : <div className={`finance-large-chart ${chartPoints.length < 2 && !historyLoading ? "has-no-history" : ""}`}>{historyLoading ? <p className="finance-chart-loading">Loading historical prices…</p> : <Sparkline points={chartPoints} rising={(selectedChange ?? 0) >= 0} large/>}</div>)}
            {!isPair && !(chartSource === "FIXED" && normalizeCurrency(unit) === normalizeCurrency(selectedCurrency)) && chartPoints.length >= 2 && <div className="finance-chart-axis"><span>Earlier</span><span>{chartPoints.length} samples · {selectedChange == null ? "" : `${selectedChange >= 0 ? "+" : ""}${selectedChange.toFixed(2)}%`}</span><span>Latest</span></div>}
            <div className="finance-chart-footer"><span><span className="finance-live-off-dot"/>{formatTime((liveSelected ?? selected).priceUpdatedAt)}{chartSource ? ` · ${sourceLabels[chartSource] ?? chartSource}` : ""}</span><button type="button" onClick={() => onAsk(`Analyze ${selected.name} (${selected.symbol}) using its market data.`, selectedPairContext)}>Research {selected.symbol} <ArrowRight size={14}/></button></div>
            {chartError && !isPair && <p className="finance-chart-warning">Live candles unavailable right now: {chartError}</p>}
            {!isPair && !(chartSource === "FIXED" && normalizeCurrency(unit) === normalizeCurrency(selectedCurrency)) && chartLow != null && chartHigh != null && <div className="finance-chart-stats"><span>Low <b>{formatPrice(chartLow)} {selectedAmount.unit}</b></span><span>High <b>{formatPrice(chartHigh)} {selectedAmount.unit}</b></span><span>Change <b className={(selectedChange ?? 0) >= 0 ? "is-up" : "is-down"}>{selectedChange == null ? "—" : `${selectedChange >= 0 ? "+" : ""}${selectedChange.toFixed(2)}%`}</b></span><span>Priced in <b>{selectedAmount.unit}</b></span></div>}
            {relatedMarkets.length > 0 && <div className="finance-related"><span className="finance-kicker">RELATED MARKETS</span><div className="finance-related-list">{relatedMarkets.map((item) => { const priceView = displayAmount(item.lastPrice, item.priceUnit); return <button type="button" key={item.id} onClick={() => setSelectedId(item.id)}><strong>{item.symbol}</strong><span>{priceView.amount} {priceView.unit}</span><Change value={item.percentChange24h}/></button>; })}</div></div>}
          </> : <div className="finance-empty-watchlist">{loading ? "Loading configured instruments…" : "No enabled Forex or Crypto instruments are available yet. Ask an administrator to enable instruments and a price provider."}</div>}
        </section>
        <section className="finance-panel finance-movers-panel">
          <div className="finance-panel-header"><div><span className="finance-kicker">ADMIN-CONFIGURED INSTRUMENTS</span><h2>Explore markets</h2></div><span className="finance-section-meta">{visibleInstruments.length} available</span></div>
          <div className="finance-asset-filters"><div className="finance-find-asset"><Search size={16}/><label className="sr-only" htmlFor="finance-search">Search instruments</label><input id="finance-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search any symbol or currency pair…"/>{search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={14}/></button>}</div><span><SlidersHorizontal size={14}/> {searching ? "Searching…" : `${visibleInstruments.length} instruments`}</span></div>
          <div className="finance-market-table" role="table" aria-label="Available market instruments"><div className="finance-table-head" role="row"><span role="columnheader">Instrument</span><span role="columnheader">Price</span><span role="columnheader">Status</span><span role="columnheader">Updated</span><span role="columnheader">Add</span></div>
             {visibleInstruments.map((item) => {
               const saved = personalWatchlist.some((entry) => entry.id === item.id);
               const liveItem = ticker.find((entry) => entry.id === item.id);
               const currentItem = liveItem ? { ...item, lastPrice: liveItem.lastPrice ?? item.lastPrice, priceUpdatedAt: liveItem.priceUpdatedAt ?? item.priceUpdatedAt, freshness: liveItem.freshness } : item;
               const priceView = displayAmount(currentItem.lastPrice, liveItem?.priceUnit ?? quoteCurrencyFor(item));
               return <div className={`finance-table-row ${item.id === selectedId ? "is-selected" : ""}`} key={item.id} role="row">
                <button className="finance-table-asset" role="cell" type="button" onClick={() => openInstrument(item)}><AssetGlyph instrument={item}/><span><strong>{item.name}</strong><small>{item.symbol} · {categoryName(item.market)}</small></span></button>
                 <span className="finance-table-price" role="cell">{priceView.amount} {priceView.unit}</span><span role="cell" className="finance-section-meta">{currentItem.freshness === "FRESH" ? "Live" : currentItem.freshness === "STALE" ? "Delayed" : "No data"}</span><span role="cell" className="finance-section-meta">{currentItem.priceUpdatedAt ? new Date(currentItem.priceUpdatedAt).toLocaleTimeString() : "—"}</span>
                <span className="finance-table-save" role="cell"><button type="button" aria-label={saved ? "Remove from watchlist" : "Add to watchlist"} onClick={() => void toggleWatchlist(item)}><Star size={16} fill={saved ? "currentColor" : "none"}/></button></span>
               </div>;
             })}
            {!loading && visibleInstruments.length === 0 && <p className="finance-empty-search">{search ? "No enabled instrument matches this search." : "No instruments are configured for this market yet."}</p>}
          </div>
        </section>
      </div>
      <aside className="finance-secondary-column">
        <section className="finance-panel finance-watchlist-panel"><div className="finance-panel-header"><div><span className="finance-kicker">PERSONAL TRACKING</span><h2>Your watchlist</h2></div><button type="button" className="finance-icon-link" onClick={() => onNavigate("Watchlist")}><ArrowUpRight size={17}/></button></div><p className="finance-side-helper">Your saved Forex and Crypto instruments.</p>
          <div className="finance-watchlist-rows">{personalWatchlist.length ? personalWatchlist.map((item) => {
            const liveItem = ticker.find((entry) => entry.id === item.id);
            const priceView = displayAmount(liveItem?.lastPrice ?? item.lastPrice, liveItem?.priceUnit ?? quoteCurrencyFor(item));
            const freshness = liveItem?.freshness ?? item.freshness ?? "NO_DATA";
            return <button key={item.id} type="button" className="finance-watchlist-row" onClick={() => openInstrument(item)}><AssetGlyph instrument={item}/><span className="finance-watchlist-name"><strong>{item.name}</strong><small>{item.symbol}</small></span><span className="finance-watchlist-number"><strong>{priceView.amount}</strong><small>{priceView.unit} · {freshness === "FRESH" ? "Live" : freshness === "STALE" ? "Delayed" : "No data"}</small></span></button>;
          }) : <div className="finance-empty-watchlist"><BookmarkPlus size={21}/><p>Add instruments from Explore markets.</p></div>}</div><button className="finance-side-action" type="button" onClick={() => onNavigate("Watchlist")}>Open watchlist <ArrowRight size={15}/></button>
        </section>
        <section className="finance-panel finance-insight-panel"><div className="finance-panel-header"><div><span className="finance-kicker">DATA STATUS</span><h2>Market feed</h2></div><span className={`finance-feed-health is-${feedStatus.toLowerCase().replace(/\s+/g, "-")}`}>{feedStatus}</span></div>
          <p className="finance-feed-summary">{feedStats.total ? `${feedStats.total} configured instruments · ${tickerMeta?.source ?? "Backend provider feed"}` : tickerLoaded ? "No configured instruments were returned by the market feed." : "Connecting to configured market providers…"}</p>
          <div className="finance-feed-counts"><span className="is-live"><b>{feedStats.live}</b> Live</span><span className="is-delayed"><b>{feedStats.delayed}</b> Delayed</span><span className="is-missing"><b>{feedStats.unavailable}</b> No data</span></div>
          <p className="finance-section-meta">Latest provider quote: {latestProviderQuoteAt ? latestProviderQuoteAt.toLocaleString() : "No quote timestamp"}</p>
          <p className="finance-section-meta">Feed checked: {tickerAt ? tickerAt.toLocaleTimeString() : "Not checked yet"} · DB sync: {formatTime(lastUpdated)} · FX rates: {fxRates?.source ? `${fxRates.source} (${fxRates.updatedAt ? formatTime(fxRates.updatedAt) : "updated"})` : fxError ? "Unavailable" : "Loading"}</p>
          {(tickerError || fxError) && <p className="finance-feed-error" role="status">{tickerError || fxError}</p>}
          <button className="finance-side-action" type="button" onClick={() => void refreshMarketFeed()} disabled={feedRefreshing}>{feedRefreshing ? "Refreshing market data…" : "Refresh market data"} <ArrowRight size={15}/></button>
        </section>
        <section className="finance-panel finance-quick-panel"><div className="finance-panel-header"><div><span className="finance-kicker">QUICK ACCESS</span><h2>Tools & research</h2></div><LineChart size={17}/></div>
          {[{ title: "Market news AI", copy: "Understand news impact", icon: Newspaper, route: "Trading News AI" }, { title: "Chart & Strategy AI", copy: "Research chart structure", icon: LineChart, route: "Chart & Strategy AI" }, { title: "Risk planner", copy: "Plan before you trade", icon: ShieldCheck, route: "Risk Planner" }].map(({ title, copy, icon: Icon, route }) => <button className="finance-quick-link" key={title} type="button" onClick={() => onNavigate(route)}><span className="finance-quick-icon"><Icon size={17}/></span><span><strong>{title}</strong><small>{copy}</small></span><ChevronRight size={15}/></button>)}
        </section>
      </aside>
    </div>
    <div className="finance-footer-info"><CircleHelp size={14}/><span>Market prices and historical records depend on provider availability and synchronization. Stale or missing data is identified rather than replaced with sample values. Trading involves risk.</span></div>
  </div>;
}
