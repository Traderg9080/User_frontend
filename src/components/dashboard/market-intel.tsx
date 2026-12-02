"use client";

/* TWAI_V19_PAIR_LEG_INTERACTIONS: each original base/quote chart now supports hover price tracking and anchored zoom. */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Copy, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { useLiveMarkets } from "@/lib/use-live-fx";
import { formatNumber, normalizeCurrency, type TickerItem } from "@/lib/fx";
import { apiRequest } from "@/services/api-client";
import { getLiveNews, type LiveNewsData, type LiveNewsItem } from "@/services/market-news";
import { getEconomicCalendar, type CalendarData, type CalendarEvent } from "@/services/market-calendar";
import "./live-news.css";
import "./live-calendar.css";
import "./market-intel.css";
import { PairComparisonChart, PairLegHistoryChart } from "./pair-comparison-chart";
import { PairCandlestickChart } from "./pair-candlestick-chart"; // TWAI_V22_PAIR_OHLC_CANDLE_IMPORT
import { InteractiveSingleChart } from "./interactive-single-chart"; // TWAI_V20_SINGLE_CHART_ZOOM

type Props = { selectedCurrency: string; onAsk: (prompt: string) => void; onNavigate: (page: string) => void };

/* ------------------------------ shared helpers ------------------------------ */
const HOUR = 3_600_000, DAY = 86_400_000;
export function timeAgo(value: string | null): string {
  if (!value) return "time unknown";
  const m = Math.floor(Math.max(0, Date.now() - new Date(value).getTime()) / 60_000);
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h} hr ago`;
  return new Date(value).toLocaleDateString([], { month: "short", day: "numeric" });
}
export function countdown(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "now";
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d >= 1 ? `in ${d}d ${h % 24}h` : h >= 1 ? `in ${h}h ${m % 60}m` : `in ${m}m`;
}
export const signed = (n: number | null | undefined) => (n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`);
const NEWS_CODE: Record<string, string> = { USDT: "USDT", USDC: "USDT" };
const codeOf = (c: string) => NEWS_CODE[c.toUpperCase()] ?? c.toUpperCase();
/** Asset codes an instrument touches, e.g. "ETH/USDT" -> ETH, USDT. */
export function assetsOfItem(i: TickerItem): string[] {
  const parts = i.kind === "PAIR" ? [i.baseCurrency, i.quoteCurrency, ...i.symbol.split("/")] : [i.symbol, i.baseCurrency];
  return [...new Set(parts.filter(Boolean).map((p) => codeOf(String(p).replace(/[^A-Za-z]/g, ""))).filter((p) => p.length >= 2))];
}
const toneClass = (t: LiveNewsItem["tone"]) => (t === "BULLISH" ? "is-bullish" : t === "BEARISH" ? "is-bearish" : "");

function usePolling<T>(loader: () => Promise<T>, everyMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const run = useCallback(async (silent: boolean) => {
    if (busy.current) return;
    busy.current = true; if (silent) setRefreshing(true); else setLoading(true);
    try { setData(await loader()); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load live data."); }
    finally { busy.current = false; setLoading(false); setRefreshing(false); }
  }, [loader]);
  useEffect(() => { void run(false); }, [run]);
  useEffect(() => { const t = window.setInterval(() => { if (!document.hidden) void run(true); }, everyMs); return () => window.clearInterval(t); }, [run, everyMs]);
  return { data, error, loading, refreshing, reload: () => run(true) };
}
const useNews = (limit = 60) => usePolling<LiveNewsData>(useCallback(() => getLiveNews({ limit }), [limit]), 60_000);
function useCalendar(backH: number, aheadH: number) {
  return usePolling<CalendarData>(useCallback(() => {
    const now = Date.now();
    return getEconomicCalendar({ from: new Date(now - backH * HOUR), to: new Date(now + aheadH * HOUR) });
  }, [backH, aheadH]), 60_000);
}

export function Spark({ points, rising, height = 90 }: { points: number[]; rising: boolean; height?: number }) {
  if (points.length < 2) return <div className="intel-nochart">No live chart data yet</div>;
  const color = rising ? "#42ad98" : "#d47c80";
  const min = Math.min(...points), max = Math.max(...points), spread = max - min || 1;
  const w = 600, pad = 6;
  const d = points.map((v, i) => `${i ? "L" : "M"}${(pad + (i * (w - pad * 2)) / (points.length - 1)).toFixed(1)} ${(height - pad - ((v - min) / spread) * (height - pad * 2)).toFixed(1)}`).join(" ");
  return <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" role="img" aria-label="Live price chart" style={{ width: "100%", height }}>
    <path d={`${d} L ${w - pad} ${height} L ${pad} ${height} Z`} fill={color} opacity=".1"/>
    <path d={d} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
  </svg>;
}


/* ------------------------- pair comparison: both live legs on one shared chart ------------------------- */
export type Leg = { asset: string; role: "BASE" | "QUOTE"; unit: string; price: number | null; percentChange: number | null; points: number[]; source: string; error?: string };
const LEG_SOURCES: Record<string, string> = { BINANCE: "Binance live candles", BINANCE_DERIVED: "Binance live candles (USDT from USDC/USDT)", TWELVEDATA: "Twelve Data live candles", YAHOO: "Yahoo Finance live candles", FX_DERIVED: "Live FX rate history", FIXED: "Reference asset", STORED: "Stored provider samples", DERIVED_LATEST: "Derived from the latest pair rate" };
export type Range = "24h" | "7d" | "30d";
export const RANGE_TABS: { id: Range; label: string }[] = [{ id: "24h", label: "24H" }, { id: "7d", label: "7D" }, { id: "30d", label: "30D" }];

export function useLegs(id: string, isPair: boolean, range: Range, currency: string, crypto: boolean) {
  const [legs, setLegs] = useState<Leg[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!id || !isPair) { setLegs([]); return; }
    let alive = true;
    const load = (first: boolean) => {
      if (first) setLoading(true);
      return apiRequest<{ data: { legs: Leg[] } }>(`/user/market-data/breakdown/${encodeURIComponent(id)}?range=${range}&currency=${encodeURIComponent(currency)}`)
        .then((r) => { if (alive) setLegs(r.data?.legs ?? []); })
        .catch(() => { if (alive && first) setLegs([]); })
        .finally(() => { if (alive && first) setLoading(false); });
    };
    setLegs([]); void load(true);
    const t = window.setInterval(() => { if (!document.hidden) void load(false); }, crypto ? 10_000 : 15_000);
    return () => { alive = false; window.clearInterval(t); };
  }, [id, isPair, range, currency, crypto]);
  return { legs, loading };
}

/** Closing prices for one instrument over a range (used for single instruments). */
export function useChartCloses(id: string, range: Range, currency: string, crypto: boolean) {
  const [closes, setCloses] = useState<number[]>([]);
  useEffect(() => {
    if (!id) { setCloses([]); return; }
    let alive = true;
    const load = () => apiRequest<{ data: { points: { close: number }[] } }>(`/user/market-data/chart/${encodeURIComponent(id)}?range=${range}&currency=${encodeURIComponent(currency)}`)
      .then((r) => { if (alive) setCloses((r.data?.points ?? []).map((p) => p.close)); }).catch(() => undefined);
    setCloses([]); void load();
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, crypto ? 15_000 : 60_000);
    return () => { alive = false; window.clearInterval(t); };
  }, [id, range, currency, crypto]);
  return closes;
}

export function RangeTabs({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return <div className="finance-chart-periods" role="tablist" aria-label="Chart range" style={{ margin: 0 }}>{RANGE_TABS.map((r) => <button key={r.id} type="button" role="tab" aria-selected={value === r.id} className={value === r.id ? "is-active" : ""} onClick={() => onChange(r.id)}>{r.label}</button>)}</div>;
}

/* TWAI_V18_ADDITIVE_PAIR_CHARTS: original separate leg cards plus new overlay chart. */
export function PairLegs({ instrumentId, market, legs, loading, convert, selectedCurrency, pair, range }: { instrumentId: string; market: "FOREX" | "CRYPTO"; legs: Leg[]; loading: boolean; range?: string; convert: (v: number | string | null | undefined, c: string) => { value: number | null; unit: string }; selectedCurrency: string; pair: string }) {
  return <>
    <section className="pair-separate-leg-section" aria-label={`Separate live charts for ${pair}`}>
      <div className="finance-breakdown-head"><strong>Separate pair charts · {pair}</strong><span>The original base-asset and quote-asset charts remain available</span></div>
      {loading && !legs.length ? <div className="news-empty"><p>Loading both sides of {pair}…</p></div>
        : !legs.length ? <div className="news-empty"><p>No live data for the two sides of {pair} yet.</p></div>
        : <div className="intel-legs">{legs.map((leg) => {
          const price = convert(leg.price, leg.unit), pc = leg.percentChange;
          const lo = leg.points.length ? convert(Math.min(...leg.points), leg.unit) : null, hi = leg.points.length ? convert(Math.max(...leg.points), leg.unit) : null;
          const reference = leg.source === "FIXED" && normalizeCurrency(leg.unit) === normalizeCurrency(selectedCurrency);
          return <div className="intel-leg" key={leg.role + leg.asset}>
            <div className="intel-leg-top"><span><b>{leg.asset}</b><small>{leg.role === "BASE" ? "Base asset" : "Quote asset"} · in {price.unit}</small></span><em className={pc == null ? "" : pc >= 0 ? "is-up" : "is-down"}>{signed(pc)}</em></div>
            <strong className="intel-leg-price">{price.value != null ? formatNumber(price.value) : "—"}</strong>
            {reference || leg.source === "FIXED" ? <div className="intel-nochart"><b>{leg.asset} is a reference currency</b><br/>The provider has no independent historical movement to chart for this leg.</div>
              : leg.points.length > 1 ? <><PairLegHistoryChart asset={leg.asset} role={leg.role} points={leg.points} livePrice={leg.price} unit={leg.unit} selectedCurrency={selectedCurrency} range={range} convert={convert}/><div className="intel-leg-range"><span>Low {lo?.value != null ? formatNumber(lo.value) : "—"}</span><span>High {hi?.value != null ? formatNumber(hi.value) : "—"}</span></div></>
              : <div className="intel-nochart">{leg.error || `No chart data for ${leg.asset}.`}</div>}
            <small className="intel-leg-source">{LEG_SOURCES[leg.source] ?? (leg.source === "NONE" ? "Provider has no data for this asset" : leg.source)}</small>
          </div>;
        })}</div>}
    </section>
    <section className="pair-combined-section" aria-label={`Combined interactive comparison for ${pair}`}>
      <div className="finance-breakdown-head"><strong>Combined interactive pair chart · {pair}</strong><span>Pink = base asset · Yellow = quote asset · hover, zoom and pan</span></div>
      <PairComparisonChart legs={legs} loading={loading} convert={convert} selectedCurrency={selectedCurrency} pair={pair} range={range}/>
    </section>
    {/* TWAI_V22_PAIR_OHLC_CANDLE_SHARED: true pair OHLC candles, additional to line charts. */}
    <section className="pair-candlestick-section" aria-label={`Actual OHLC candlesticks for ${pair}`}>
      <PairCandlestickChart instrumentId={instrumentId} pair={pair} market={market} range={range === "7d" || range === "30d" ? range : "24h"} currency={selectedCurrency}/>
    </section>
  </>;
}

export function Shell({ title, accent, subtitle, live, onRefresh, refreshing, actions, className, children }: { title: string; accent: string; subtitle: string; live?: Date | null; onRefresh?: () => void; refreshing?: boolean; actions?: ReactNode; className?: string; children?: ReactNode }) {
  return <div className={["intel-live", "news-live", "cal-live", className].filter(Boolean).join(" ")} aria-label={`${title} ${accent}`}>
    <div className="news-head">
      <div>
        <div className="finance-eyebrow"><span className="finance-eyebrow-mark"/>TRADER WORLD / MARKET INTELLIGENCE</div>
        <h1>{title} <span className="finance-heading-muted">{accent}</span></h1>
        <p>{subtitle}</p>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {live !== undefined && <span className="finance-ticker-live"><i/> {live ? `Live · ${live.toLocaleTimeString()}` : "Connecting…"}</span>}
        {onRefresh && <button type="button" className="finance-outline-button" onClick={onRefresh} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "spin" : ""}/> Refresh</button>}
        {actions}
      </div>
    </div>
    {children}
    <div className="finance-footer-info"><span>Calculations and automated summaries are estimates for research and education only, not financial advice.</span></div>
  </div>;
}
export const Panel = ({ kicker, title, meta, children }: { kicker: string; title: string; meta?: string; children?: ReactNode }) =>
  <section className="finance-panel"><div className="finance-panel-header"><div><span className="finance-kicker">{kicker}</span><h2>{title}</h2></div>{meta && <span className="finance-section-meta">{meta}</span>}</div>{children}</section>;
export const Empty = ({ children }: { children?: ReactNode }) => <div className="news-empty"><p>{children}</p></div>;
const Err = ({ message, onRetry }: { message: string; onRetry: () => void }) => <div className="news-error" role="alert">{message} <button type="button" className="finance-text-link" onClick={onRetry}>Retry</button></div>;

function NewsRow({ item, onAsk }: { item: LiveNewsItem; onAsk?: (i: LiveNewsItem) => void }) {
  return <div className="intel-news-row">
    <div className="news-meta"><b>{item.source}</b><span>·</span><span>{timeAgo(item.publishedAt)}</span>{item.tone !== "NEUTRAL" && <span className={`news-badge ${toneClass(item.tone)}`}>{item.tone}</span>}</div>
    <a className="news-title" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
    {onAsk && <button type="button" className="news-ai-btn" style={{ marginLeft: 0, alignSelf: "flex-start" }} onClick={() => onAsk(item)}><Sparkles size={13}/> Ask AI</button>}
  </div>;
}
function EventRow({ e, mark }: { e: CalendarEvent; mark?: boolean }) {
  return <div className={`intel-event-row ${mark ? "is-next" : ""}`}>
    <span className="cal-cur">{e.currency}</span>
    <span className={`cal-impact is-${e.impact.toLowerCase()}`} title={`${e.impact.toLowerCase()} impact`}><i/><i/><i/></span>
    <span className="intel-event-title">{e.title}<small>{new Date(e.eventAt).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })} · {e.status === "UPCOMING" ? countdown(e.eventAt) : e.actual ? `actual ${e.actual}` : "awaiting"}</small></span>
    <span className="intel-event-vals"><small>F</small> {e.forecast || "—"} <small>P</small> {e.previous || "—"}</span>
  </div>;
}

/* =============================== WHY MARKET MOVING =============================== */
export function WhyMarketMoving({ selectedCurrency, onAsk, onNavigate }: Props) {
  const { ticker, updatedAt, convert } = useLiveMarkets(selectedCurrency, true);
  const news = useNews(80); const cal = useCalendar(12, 48);
  const [pick, setPick] = useState("");
  const [range, setRange] = useState<Range>("24h");
  const sorted = useMemo(() => [...ticker].sort((a, b) => Math.abs(b.percentChange24h ?? 0) - Math.abs(a.percentChange24h ?? 0)), [ticker]);
  const item = ticker.find((t) => t.id === pick) ?? sorted[0] ?? null;
  const codes = item ? assetsOfItem(item) : [];
  const headlines = (news.data?.items ?? []).filter((n) => n.assets.some((a) => codes.includes(a))).slice(0, 6);
  const events = (cal.data?.events ?? []).filter((e) => codes.includes(e.currency) || (item?.market === "CRYPTO" && e.currency === "USD" && e.impact === "HIGH")).slice(0, 8);
  const nextEvent = events.find((e) => e.status === "UPCOMING");
  const bull = headlines.filter((h) => h.tone === "BULLISH").length, bear = headlines.filter((h) => h.tone === "BEARISH").length;
  const price = item ? convert(item.lastPrice, item.priceUnit) : null;
  const pct = item?.percentChange24h ?? null;
  const isPair = item?.kind === "PAIR";
  const { legs, loading: legsLoading } = useLegs(item?.id ?? "", isPair, range, selectedCurrency, item?.market === "CRYPTO");
  const closes = useChartCloses(item?.id ?? "", range, selectedCurrency, item?.market === "CRYPTO");
  const summary = item ? [
    `${item.name} (${item.symbol}) is ${pct == null ? "showing no 24h change data" : pct === 0 ? "flat" : pct > 0 ? `up ${pct.toFixed(2)}%` : `down ${Math.abs(pct).toFixed(2)}%`} over the last 24h${price?.value != null ? ` at ${formatNumber(price.value)} ${price.unit}` : ""}.`,
    headlines.length ? `${headlines.length} recent headline${headlines.length > 1 ? "s" : ""} mention ${codes.join("/")}: ${bull} bullish, ${bear} bearish, ${headlines.length - bull - bear} neutral in tone.` : `No recent headlines mention ${codes.join("/")} directly.`,
    nextEvent ? `Next scheduled driver: ${nextEvent.currency} ${nextEvent.title} ${countdown(nextEvent.eventAt)}.` : "No related scheduled event in the next 48 hours."
  ].join(" ") : "";
  const movers = sorted.filter((t) => t.id !== item?.id && t.percentChange24h != null).slice(0, 4);
  const ask = () => item && onAsk(`Explain why ${item.name} (${item.symbol}) is moving right now (research only, not financial advice).\n\nLive data: ${summary}\n\nHeadlines:\n${headlines.map((h, i) => `${i + 1}. ${h.title} (${h.source}, ${h.tone.toLowerCase()})`).join("\n") || "none"}\n\nRelated events:\n${events.map((e) => `${e.currency} ${e.title} (${new Date(e.eventAt).toLocaleString()}, forecast ${e.forecast || "n/a"}, previous ${e.previous || "n/a"})`).join("\n") || "none"}\n\nGive the likely drivers, what could change the picture, and levels/risks to watch.`);
  return <Shell title="Why Market" accent="Moving?" subtitle="Pick any live instrument to see its price move together with the headlines and scheduled events behind it." live={updatedAt}
    onRefresh={() => { void news.reload(); void cal.reload(); }} refreshing={news.refreshing || cal.refreshing}
    actions={<button type="button" className="finance-outline-button" onClick={ask} disabled={!item}><Sparkles size={14}/> Explain with AI</button>}>
    <div className="news-toolbar">
      <select className="cal-select intel-select" aria-label="Instrument" value={item?.id ?? ""} onChange={(e) => setPick(e.target.value)}>
        {sorted.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.symbol}) {signed(t.percentChange24h)}</option>)}
      </select>
      <span className="finance-section-meta">Sorted by biggest 24h move · prices shown in {selectedCurrency}</span>
    </div>
    {!ticker.length ? <Empty>Waiting for live prices… add instruments in the admin panel if the list stays empty.</Empty> : item && <div className="news-layout">
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <Panel kicker="LIVE MOVE" title={item.name} meta={item.freshness === "FRESH" ? "Live" : item.freshness === "STALE" ? "Delayed" : "No data"}>
          <div className="intel-price"><b>{price?.value != null ? formatNumber(price.value) : "—"}</b><span>{price?.unit}</span><em className={pct == null ? "" : pct >= 0 ? "is-up" : "is-down"}>{signed(pct)}</em></div>
          <div className="news-toolbar" style={{ margin: "6px 0 10px" }}><span className="finance-section-meta">{isPair ? `${item.symbol}: separate leg charts plus a combined interactive overlay` : "Live price chart"}</span><RangeTabs value={range} onChange={setRange}/></div>
          {isPair
            ? <PairLegs instrumentId={item.id} market={item.market} legs={legs} loading={legsLoading} convert={convert} selectedCurrency={selectedCurrency} pair={item.symbol} range={range}/>
            : <InteractiveSingleChart key={`${item.id}-${range}`} series={[{ id: "price", label: item.symbol, color: (closes.length > 1 ? closes[closes.length - 1] >= closes[0] : (pct ?? 0) >= 0) ? "#32d583" : "#ff647a", values: closes.length > 1 ? closes : item.spark }]} unit={price?.unit ?? selectedCurrency} height={190} ariaLabel={`${item.name} interactive price chart`}/>}
          <p className="intel-summary"><Sparkles size={14}/> {summary}</p>
        </Panel>
        <Panel kicker="NEWS DRIVERS" title={`Headlines mentioning ${codes.join(" / ")}`} meta={`${headlines.length} found`}>
          {news.error && <Err message={news.error} onRetry={() => void news.reload()}/>}
          {!headlines.length && !news.loading && <Empty>No recent headline mentions these assets.</Empty>}
          {headlines.map((h) => <NewsRow key={h.id} item={h} onAsk={(i) => onAsk(`How does this headline affect ${item.symbol}? ${i.title} (${i.source}). Research only.`)}/>)}
        </Panel>
      </div>
      <aside className="news-side">
        <Panel kicker="SCHEDULED DRIVERS" title="Events (−12h to +48h)">
          {cal.error && <Err message={cal.error} onRetry={() => void cal.reload()}/>}
          {!events.length && !cal.loading && <Empty>No related events in this window.</Empty>}
          {events.map((e) => <EventRow key={e.id} e={e} mark={e.id === nextEvent?.id}/>)}
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Economic Calendar")}>Full calendar <ArrowUpRight size={14}/></button>
        </Panel>
        <Panel kicker="MARKET CONTEXT" title="Other big movers">
          {movers.map((m) => <button key={m.id} type="button" className="intel-mover" onClick={() => setPick(m.id)}><span>{m.name}<small>{m.symbol}</small></span><em className={(m.percentChange24h ?? 0) >= 0 ? "is-up" : "is-down"}>{signed(m.percentChange24h)}</em></button>)}
        </Panel>
      </aside>
    </div>}
  </Shell>;
}

/* =============================== CENTRAL BANK INTELLIGENCE =============================== */
const BANKS = [
  { id: "fed", name: "Federal Reserve", short: "Fed", currency: "USD", re: /\b(fed|fomc|federal reserve|powell)\b/i },
  { id: "ecb", name: "European Central Bank", short: "ECB", currency: "EUR", re: /\b(ecb|european central bank|lagarde)\b/i },
  { id: "boe", name: "Bank of England", short: "BoE", currency: "GBP", re: /\b(boe|bank of england|bailey)\b/i },
  { id: "boj", name: "Bank of Japan", short: "BoJ", currency: "JPY", re: /\b(boj|bank of japan|ueda)\b/i },
  { id: "rbi", name: "Reserve Bank of India", short: "RBI", currency: "INR", re: /\b(rbi|reserve bank of india|malhotra)\b/i },
  { id: "snb", name: "Swiss National Bank", short: "SNB", currency: "CHF", re: /\b(snb|swiss national bank)\b/i },
  { id: "rba", name: "Reserve Bank of Australia", short: "RBA", currency: "AUD", re: /\b(rba|reserve bank of australia)\b/i },
  { id: "boc", name: "Bank of Canada", short: "BoC", currency: "CAD", re: /\b(boc|bank of canada)\b/i },
  { id: "rbnz", name: "Reserve Bank of NZ", short: "RBNZ", currency: "NZD", re: /\b(rbnz|reserve bank of new zealand)\b/i }
] as const;
const POLICY_RE = /interest rate|rate decision|monetary policy|fomc|cash rate|bank rate|policy rate|minutes|press conference|rate statement|governor|speaks|testif/i;
const RATE_RE = /interest rate|rate decision|cash rate|bank rate|policy rate|fomc.*(rate|statement)|rate statement/i;

export function CentralBankIntelligence({ onAsk, onNavigate }: Omit<Props, "selectedCurrency"> & { selectedCurrency?: string }) {
  const news = useNews(100);
  const cal = usePolling<CalendarData>(useCallback(() => { const now = Date.now(); return getEconomicCalendar({ from: new Date(now - 14 * DAY), to: new Date(now + 14 * DAY) }); }, []), 120_000);
  const [sel, setSel] = useState<string>("fed");
  const rows = useMemo(() => BANKS.map((b) => {
    const events = (cal.data?.events ?? []).filter((e) => e.currency === b.currency && POLICY_RE.test(e.title));
    const upcoming = events.filter((e) => e.status === "UPCOMING");
    const lastRate = [...events].filter((e) => RATE_RE.test(e.title) && e.status !== "UPCOMING").pop() ?? null;
    const nextRate = upcoming.find((e) => RATE_RE.test(e.title)) ?? null;
    const heads = (news.data?.items ?? []).filter((n) => b.re.test(`${n.title} ${n.summary}`));
    const score = heads.length ? heads.reduce((a, h) => a + (h.sentiment ?? 0), 0) / heads.length : null;
    return { bank: b, events, next: upcoming[0] ?? null, lastRate, nextRate, heads, score };
  }), [cal.data, news.data]);
  const current = rows.find((r) => r.bank.id === sel) ?? rows[0];
  const ask = () => onAsk(`Give me a central bank intelligence brief for the ${current.bank.name} (${current.bank.currency}) — research only, not financial advice.\n\nLast rate event: ${current.lastRate ? `${current.lastRate.title}: actual ${current.lastRate.actual || "n/a"}, forecast ${current.lastRate.forecast || "n/a"}, previous ${current.lastRate.previous || "n/a"}` : "none in the last 14 days"}\nNext scheduled: ${current.next ? `${current.next.title} ${countdown(current.next.eventAt)}` : "none in the next 14 days"}\n\nRecent headlines:\n${current.heads.slice(0, 6).map((h, i) => `${i + 1}. ${h.title} (${h.source})`).join("\n") || "none"}\n\nExplain the policy stance, what markets expect next and which pairs are most sensitive.`);
  return <Shell title="Central Bank" accent="Intelligence" subtitle="Upcoming policy events, latest rate decisions and central-bank headlines for the major currencies (last and next 14 days)." live={cal.data ? new Date(cal.data.generatedAt) : null}
    onRefresh={() => { void news.reload(); void cal.reload(); }} refreshing={news.refreshing || cal.refreshing}
    actions={<button type="button" className="finance-outline-button" onClick={ask}><Sparkles size={14}/> AI brief</button>}>
    {cal.error && <Err message={cal.error} onRetry={() => void cal.reload()}/>}
    <div className="intel-bank-grid">
      {rows.map((r) => <button key={r.bank.id} type="button" className={`intel-bank ${r.bank.id === current.bank.id ? "is-active" : ""}`} onClick={() => setSel(r.bank.id)}>
        <span className="intel-bank-top"><b>{r.bank.short}</b><span className="cal-cur">{r.bank.currency}</span></span>
        <small>{r.bank.name}</small>
        <span className="intel-bank-line">{r.next ? <>Next: {r.next.title.replace(/\s*\(.*?\)/, "")} <em>{countdown(r.next.eventAt)}</em></> : "No policy event scheduled"}</span>
        <span className="intel-bank-line">{r.lastRate?.actual ? <>Last rate: <b>{r.lastRate.actual}</b> <small>(prev {r.lastRate.previous || "—"})</small></> : r.nextRate ? <>Rate decision <em>{countdown(r.nextRate.eventAt)}</em></> : "Rate: no decision in window"}</span>
        <span className="intel-bank-line"><span className={`news-badge ${r.score == null ? "" : r.score >= 0.1 ? "is-bullish" : r.score <= -0.1 ? "is-bearish" : ""}`}>{r.score == null ? "NO NEWS" : r.score >= 0.1 ? "HAWKISH-LEAN" : r.score <= -0.1 ? "DOVISH-LEAN" : "NEUTRAL TONE"}</span> {r.heads.length} headlines</span>
      </button>)}
    </div>
    <div className="news-layout">
      <Panel kicker={current.bank.short.toUpperCase()} title={`${current.bank.name} headlines`} meta={`${current.heads.length} stories`}>
        {!current.heads.length && !news.loading && <Empty>No live headlines mention the {current.bank.short} right now.</Empty>}
        {current.heads.slice(0, 8).map((h) => <NewsRow key={h.id} item={h} onAsk={(i) => onAsk(`What does this mean for ${current.bank.currency} and policy expectations? ${i.title} (${i.source}). Research only.`)}/>)}
        <p className="finance-side-helper" style={{ marginTop: 10 }}>Tone labels are keyword estimates, not official policy-stance ratings.</p>
      </Panel>
      <aside className="news-side">
        <Panel kicker="POLICY CALENDAR" title={`${current.bank.currency} events`}>
          {!current.events.length && !cal.loading && <Empty>No policy events for {current.bank.currency} in this ±14 day window{current.bank.currency === "INR" ? " (the calendar source rarely lists RBI)" : ""}.</Empty>}
          {current.events.slice(-10).map((e) => <EventRow key={e.id} e={e} mark={e.id === current.next?.id}/>)}
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Economic Calendar")}>Open calendar <ArrowUpRight size={14}/></button>
        </Panel>
      </aside>
    </div>
  </Shell>;
}

/* =============================== NEWS IMPACT ANALYZER =============================== */
const ASSET_RE: [string, RegExp][] = [["USD", /\b(dollar|usd|fed|federal reserve|dxy)\b/i], ["EUR", /\b(euro|eur|ecb)\b/i], ["GBP", /\b(pound|sterling|gbp|boe)\b/i], ["JPY", /\b(yen|jpy|boj)\b/i], ["INR", /\b(rupee|inr|rbi)\b/i], ["CHF", /\b(franc|chf|snb)\b/i], ["AUD", /\b(aussie|aud|rba)\b/i], ["CAD", /\b(loonie|cad|boc)\b/i], ["BTC", /\b(bitcoin|btc)\b/i], ["ETH", /\b(ethereum|ether|eth)\b/i], ["SOL", /\b(solana|sol)\b/i], ["XRP", /\b(xrp|ripple)\b/i], ["USDT", /\b(tether|usdt)\b/i]];
const detect = (text: string) => ASSET_RE.filter(([, re]) => re.test(text)).map(([c]) => c);

export function NewsImpactAnalyzer({ selectedCurrency, onAsk, onNavigate }: Props) {
  const { ticker, updatedAt, convert } = useLiveMarkets(selectedCurrency, true);
  const news = useNews(40); const cal = useCalendar(2, 48);
  const [selId, setSelId] = useState(""); const [custom, setCustom] = useState("");
  const items = news.data?.items ?? [];
  const story = items.find((i) => i.id === selId) ?? items[0] ?? null;
  const customText = custom.trim();
  const headline = customText || story?.title || "";
  const body = customText ? "" : story?.summary ?? "";
  const assets = customText ? detect(customText) : story?.assets ?? [];
  const affected = ticker.filter((t) => assetsOfItem(t).some((a) => assets.includes(a)));
  const events = (cal.data?.events ?? []).filter((e) => assets.includes(e.currency)).slice(0, 5);
  const tone = customText ? null : story?.tone ?? "NEUTRAL";
  const ask = () => headline && onAsk(`Analyze the market impact of this news (research only, not financial advice).\n\nHeadline: ${headline}${body ? `\nSummary: ${body}` : ""}${story && !customText ? `\nSource: ${story.source} (${timeAgo(story.publishedAt)})` : ""}\n\nLive instruments touched:\n${affected.map((t) => `${t.symbol}: ${formatNumber(convert(t.lastPrice, t.priceUnit).value)} ${selectedCurrency} (${signed(t.percentChange24h)} 24h)`).join("\n") || "none identified"}\n\nUpcoming related events:\n${events.map((e) => `${e.currency} ${e.title} ${countdown(e.eventAt)}`).join("\n") || "none"}\n\nGive: immediate impact, likely direction by instrument, what would invalidate it, and what to watch next.`);
  return <Shell title="News Impact" accent="Analyzer" subtitle="Choose a live headline or paste your own, see which live instruments and events it touches, then run an AI impact analysis." live={updatedAt}
    onRefresh={() => { void news.reload(); void cal.reload(); }} refreshing={news.refreshing || cal.refreshing}
    actions={<button type="button" className="finance-outline-button" onClick={ask} disabled={!headline}><Sparkles size={14}/> Run AI analysis</button>}>
    <div className="news-layout">
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <Panel kicker="STEP 1" title="Headline to analyze">
          <textarea className="intel-textarea" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={400} rows={3} placeholder="Paste any headline here… or pick a live story below"/>
          {headline && <div className="intel-selected"><b>{headline}</b>{body && <p>{body}</p>}<div className="news-foot">{assets.map((a) => <span key={a} className="news-chip">{a}</span>)}{tone && tone !== "NEUTRAL" && <span className={`news-badge ${toneClass(tone)}`}>{tone}</span>}{!assets.length && <span className="finance-side-helper">No tracked asset detected in this headline.</span>}</div></div>}
        </Panel>
        <Panel kicker="STEP 2" title="Affected live instruments" meta={`${affected.length} matched`}>
          {!affected.length && <Empty>{assets.length ? `No instrument in your market list uses ${assets.join("/")}.` : "Select a headline that mentions a currency or crypto asset."}</Empty>}
          <div className="intel-impact-grid">{affected.map((t) => { const p = convert(t.lastPrice, t.priceUnit); return <div className="intel-impact-card" key={t.id}>
            <div><b>{t.name}</b><small>{t.symbol}</small></div><strong>{formatNumber(p.value)} <small>{p.unit}</small></strong>
            <em className={(t.percentChange24h ?? 0) >= 0 ? "is-up" : "is-down"}>{signed(t.percentChange24h)}</em><Spark points={t.spark} rising={(t.percentChange24h ?? 0) >= 0} height={46}/></div>; })}</div>
          {!!events.length && <><h3 className="intel-sub">Related scheduled events</h3>{events.map((e) => <EventRow key={e.id} e={e}/>)}</>}
        </Panel>
      </div>
      <aside className="news-side">
        <Panel kicker="LIVE FEED" title="Pick a story" meta={`${items.length}`}>
          {news.error && <Err message={news.error} onRetry={() => void news.reload()}/>}
          <div className="intel-story-list">{items.slice(0, 14).map((i) => <button key={i.id} type="button" className={`intel-story ${!customText && story?.id === i.id ? "is-active" : ""}`} onClick={() => { setCustom(""); setSelId(i.id); }}>
            <span>{i.title}</span><small>{i.source} · {timeAgo(i.publishedAt)}</small></button>)}</div>
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Trading News AI")}>All news <ArrowUpRight size={14}/></button>
        </Panel>
      </aside>
    </div>
  </Shell>;
}

/* =============================== DAILY MARKET BRIEF =============================== */
export function DailyMarketBrief({ selectedCurrency, onAsk, onNavigate }: Props) {
  const { ticker, updatedAt, convert } = useLiveMarkets(selectedCurrency, true);
  const news = useNews(60);
  const cal = usePolling<CalendarData>(useCallback(() => { const s = new Date(); s.setHours(0, 0, 0, 0); return getEconomicCalendar({ from: s, to: new Date(s.getTime() + DAY - 1) }); }, []), 60_000);
  const [copied, setCopied] = useState(false);
  const movers = [...ticker].filter((t) => t.percentChange24h != null).sort((a, b) => (b.percentChange24h ?? 0) - (a.percentChange24h ?? 0));
  const gainers = movers.filter((m) => (m.percentChange24h ?? 0) > 0).slice(0, 3), losers = [...movers].reverse().filter((m) => (m.percentChange24h ?? 0) < 0).slice(0, 3);
  const topNews = (news.data?.items ?? []).slice(0, 6); const pulse = news.data?.pulse;
  const keyEvents = (cal.data?.events ?? []).filter((e) => e.impact === "HIGH").slice(0, 6);
  const mood = pulse?.average == null ? "no clear signal" : pulse.average >= 0.1 ? "leaning bullish" : pulse.average <= -0.1 ? "leaning bearish" : "mixed";
  const today = new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const fmt = (t: TickerItem) => `${t.symbol} ${formatNumber(convert(t.lastPrice, t.priceUnit).value)} ${selectedCurrency} (${signed(t.percentChange24h)})`;
  const text = [`Daily Market Brief - ${today}`, "", `Headline mood: ${mood}${news.data ? ` (${pulse?.bullish} bullish / ${pulse?.neutral} neutral / ${pulse?.bearish} bearish)` : ""}`, "",
    "Top gainers: " + (gainers.map(fmt).join("; ") || "none"), "Top losers: " + (losers.map(fmt).join("; ") || "none"), "",
    "Key events today:", ...(keyEvents.map((e) => `- ${new Date(e.eventAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ${e.currency} ${e.title} (F ${e.forecast || "n/a"} / P ${e.previous || "n/a"})`)), ...(keyEvents.length ? [] : ["- none high-impact"]), "",
    "Top headlines:", ...topNews.map((n) => `- ${n.title} (${n.source})`)].join("\n");
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ } };
  return <Shell title="Daily Market" accent="Brief" subtitle={`${today} — prices, movers, headline mood and the day's high-impact events, all live.`} live={updatedAt}
    onRefresh={() => { void news.reload(); void cal.reload(); }} refreshing={news.refreshing || cal.refreshing}
    actions={<><button type="button" className="finance-outline-button" onClick={() => void copy()}><Copy size={14}/> {copied ? "Copied" : "Copy brief"}</button><button type="button" className="finance-outline-button" onClick={() => onAsk(`Write my daily market brief for ${today} from this live data. Keep it concise: overview, what moved, what to watch today, risks. Research only, not financial advice.\n\n${text}`)}><Sparkles size={14}/> AI brief</button></>}>
    <div className="intel-tiles">
      <div className="intel-tile"><span>Headline mood</span><b>{mood}</b><small>{pulse ? `${pulse.bullish} bull · ${pulse.neutral} neutral · ${pulse.bearish} bear` : "loading…"}</small></div>
      <div className="intel-tile"><span>Live instruments</span><b>{ticker.filter((t) => t.freshness === "FRESH").length} / {ticker.length}</b><small>fresh prices</small></div>
      <div className="intel-tile"><span>High-impact today</span><b>{cal.data?.counts.high ?? "—"}</b><small>{cal.data?.nextHighImpact ? `next ${cal.data.nextHighImpact.currency} ${countdown(cal.data.nextHighImpact.eventAt)}` : "none upcoming"}</small></div>
      <div className="intel-tile"><span>Stories</span><b>{news.data?.total ?? "—"}</b><small>{news.data ? `${news.data.feedStatus.liveFeedOk ? "live feeds on" : "feeds offline"}` : ""}</small></div>
    </div>
    <div className="news-layout">
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <Panel kicker="MARKETS" title="Biggest movers (24h)">
          {!movers.length && <Empty>Waiting for live prices…</Empty>}
          <div className="intel-two-col">
            <div><h3 className="intel-sub">Gainers</h3>{gainers.length ? gainers.map((m) => <div className="intel-mover is-static" key={m.id}><span>{m.name}<small>{formatNumber(convert(m.lastPrice, m.priceUnit).value)} {selectedCurrency}</small></span><em className="is-up">{signed(m.percentChange24h)}</em></div>) : <small className="finance-side-helper">None</small>}</div>
            <div><h3 className="intel-sub">Losers</h3>{losers.length ? losers.map((m) => <div className="intel-mover is-static" key={m.id}><span>{m.name}<small>{formatNumber(convert(m.lastPrice, m.priceUnit).value)} {selectedCurrency}</small></span><em className="is-down">{signed(m.percentChange24h)}</em></div>) : <small className="finance-side-helper">None</small>}</div>
          </div>
        </Panel>
        <Panel kicker="NEWS" title="Top headlines" meta={`${topNews.length}`}>
          {news.error && <Err message={news.error} onRetry={() => void news.reload()}/>}
          {topNews.map((n) => <NewsRow key={n.id} item={n}/>)}
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Trading News AI")}>More news <ExternalLink size={14}/></button>
        </Panel>
      </div>
      <aside className="news-side">
        <Panel kicker="TODAY" title="High-impact events">
          {cal.error && <Err message={cal.error} onRetry={() => void cal.reload()}/>}
          {!keyEvents.length && !cal.loading && <Empty>No high-impact events scheduled today.</Empty>}
          {keyEvents.map((e) => <EventRow key={e.id} e={e}/>)}
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Economic Calendar")}>Full calendar <ArrowUpRight size={14}/></button>
        </Panel>
      </aside>
    </div>
  </Shell>;
}
