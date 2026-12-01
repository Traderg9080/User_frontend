"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Bell, BookmarkPlus, ChevronLeft, ChevronRight, Plus, Sparkles, Star } from "lucide-react";
import { apiRequest } from "@/services/api-client";
import { formatNumber } from "@/lib/fx";
import { useLiveMarkets } from "@/lib/use-live-fx";
import { FxPairExchangeRateChart, type PairChartInstrument } from "./fx-pair-exchange-rate-chart";

type Saved = { id: string; symbol: string; name: string; isCustom?: boolean };
type Point = { time: string; open: number; high: number; low: number; close: number };
type Props = {
  selectedCurrency: string;
  onSetAlert: (symbol: string) => void;
  onOpenOverview: () => void;
  onRemoved: (symbol: string) => void;
  onAsk: (prompt: string, pair?: PairChartInstrument) => void;
};
const periods = [{ label: "24H", value: "24h" }, { label: "7D", value: "7d" }, { label: "30D", value: "30d" }] as const;

function Spark({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return <svg className="finance-ticker-spark" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="120" y1="18" y2="18" stroke="currentColor" strokeDasharray="3 4" opacity=".3"/></svg>;
  const min = Math.min(...points), max = Math.max(...points), spread = max - min || 1;
  const d = points.map((v, i) => `${i ? "L" : "M"}${(i * 120 / (points.length - 1)).toFixed(1)} ${(32 - ((v - min) / spread) * 28).toFixed(1)}`).join(" ");
  return <svg className="finance-ticker-spark" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true"><path d={d} fill="none" stroke={up ? "#42ad98" : "#d47c80"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/></svg>;
}

/** Large interactive chart: hover to read the exact price and time. */
function BigChart({ points, times, unit, rising }: { points: number[]; times: string[]; unit: string; rising: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return <div className="finance-no-chart is-large" role="status"><span>Historical price history is not available for this period.</span></div>;
  const color = rising ? "#42ad98" : "#d47c80";
  const min = Math.min(...points), max = Math.max(...points), spread = max - min || 1;
  const width = 720, height = 260, pad = 14;
  const x = (i: number) => pad + i * (width - pad * 2) / (points.length - 1);
  const y = (v: number) => height - pad - ((v - min) / spread) * (height - pad * 2);
  const line = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const h = hover == null ? null : Math.min(points.length - 1, Math.max(0, hover));
  return <div style={{ position: "relative" }}>
    <svg className="finance-sparkline is-large" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Live price chart"
      onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); setHover(Math.round(((e.clientX - box.left) / box.width) * (points.length - 1))); }}
      onPointerLeave={() => setHover(null)}>
      {[0.2, 0.45, 0.7, 0.95].map((v) => <line key={v} x1="0" x2={width} y1={height * v} y2={height * v} stroke="currentColor" strokeDasharray="3 7" strokeWidth=".8" opacity=".22"/>)}
      <path d={`${line} L ${x(points.length - 1)} ${height} L ${x(0)} ${height} Z`} fill={color} opacity=".09"/>
      <path d={line} stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke"/>
      {h != null && <><line x1={x(h)} x2={x(h)} y1="0" y2={height} stroke="currentColor" opacity=".35" vectorEffect="non-scaling-stroke"/><circle cx={x(h)} cy={y(points[h])} r="4" fill={color}/></>}
    </svg>
    <span style={{ position: "absolute", top: 2, left: 6, fontSize: 10, opacity: .7 }}>{formatNumber(max)}</span>
    <span style={{ position: "absolute", bottom: 4, left: 6, fontSize: 10, opacity: .7 }}>{formatNumber(min)}</span>
    {h != null && <div className="finance-chart-warning" style={{ position: "absolute", top: 4, left: "50%", transform: "translateX(-50%)", margin: 0, whiteSpace: "nowrap" }}>{formatNumber(points[h])} {unit}{times[h] ? ` · ${new Date(times[h]).toLocaleString()}` : ""}</div>}
    <div className="finance-chart-axis"><span>{times[0] ? new Date(times[0]).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Earlier"}</span><span>{points.length} samples</span><span>Now</span></div>
  </div>;
}

/** Real saved + personal instruments, live prices, interactive chart and AI insights, all in the top-bar currency. */
/* TWAI_WATCHLIST_CAROUSEL_V4 */
export function LiveWatchlist({ selectedCurrency, onSetAlert, onOpenOverview, onRemoved, onAsk }: Props) {
  const { ticker, updatedAt, loaded, convert } = useLiveMarkets(selectedCurrency, true);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [period, setPeriod] = useState<(typeof periods)[number]["value"]>("24h");
  const [history, setHistory] = useState<Point[]>([]);
  const [chartCurrency, setChartCurrency] = useState("");
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState("");
  const [question, setQuestion] = useState("");
  const [addId, setAddId] = useState("");
  const watchlistScrollRef = useRef<HTMLDivElement>(null);

  const loadSaved = useCallback(async () => {
    try {
      const res = await apiRequest<{ data: Saved[] }>("/user/market-data/watchlist");
      setSaved(res.data ?? []); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load your watchlist."); }
    finally { setLoadingSaved(false); }
  }, []);
  useEffect(() => { void loadSaved(); }, [loadSaved]);

  // Saved instruments + the user's own symbols from the live ticker.
  const items = useMemo(() => {
    const map = new Map<string, Saved>();
    for (const s of saved) map.set(s.id, s);
    for (const t of ticker) if (t.isCustom && !map.has(t.id)) map.set(t.id, { id: t.id, symbol: t.symbol, name: t.name, isCustom: true });
    return [...map.values()];
  }, [saved, ticker]);
  useEffect(() => { if (items.length && !items.some((i) => i.id === selectedId)) setSelectedId(items[0].id); }, [items, selectedId]);

  const liveOf = (item: Saved) => ticker.find((t) => t.id === item.id) ?? ticker.find((t) => t.symbol === item.symbol);
  const selectedItem = items.find((i) => i.id === selectedId) ?? null;
  const selectedLive = selectedItem ? liveOf(selectedItem) : undefined;
  const crypto = selectedLive?.market === "CRYPTO";

  useEffect(() => {
    if (!selectedId) { setHistory([]); return; }
    let active = true;
    const load = (silent: boolean) => {
      if (!silent) { setChartLoading(true); setHistory([]); }
      apiRequest<{ data: { points: Point[]; currency?: string; providerError?: string } }>(`/user/market-data/chart/${encodeURIComponent(selectedId)}?range=${period}&currency=${encodeURIComponent(selectedCurrency)}`)
        .then((res) => { if (active) { setHistory(res.data?.points ?? []); setChartCurrency(res.data?.currency ?? ""); setChartError(res.data?.providerError ?? ""); } })
        .catch(() => { if (active && !silent) setHistory([]); })
        .finally(() => { if (active && !silent) setChartLoading(false); });
    };
    load(false);
    const timer = window.setInterval(() => load(true), crypto ? 15_000 : 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [selectedId, period, selectedCurrency, crypto]);

  const livePrice = selectedLive ? convert(selectedLive.lastPrice, selectedLive.priceUnit) : null;
  const histRate = chartCurrency && chartCurrency !== selectedCurrency ? (convert(1, chartCurrency).value ?? 1) : 1;
  const chartValues = useMemo(() => {
    const base = history.map((p) => p.close * histRate);
    if (base.length && livePrice?.ok && livePrice.value != null) {
      // Candles and the live quote come from different feeds and can differ slightly. Align the history to the live price
      // (only for small gaps) so the chart ends on the headline price instead of jumping.
      const ratio = base[base.length - 1] ? livePrice.value / base[base.length - 1] : 1;
      if (ratio > 0.98 && ratio < 1.02) return [...base.map((v) => v * ratio), livePrice.value];
    }
    return base;
  }, [history, histRate, livePrice?.value, livePrice?.ok]);
  const chartTimes = useMemo(() => (chartValues.length > history.length ? [...history.map((p) => p.time), new Date().toISOString()] : history.map((p) => p.time)), [history, chartValues.length]);
  const first = chartValues[0], last = chartValues[chartValues.length - 1];
  const change = chartValues.length > 1 && first ? ((last - first) / first) * 100 : selectedLive?.percentChange24h ?? null;
  const low = chartValues.length ? Math.min(...chartValues) : null;
  const high = chartValues.length ? Math.max(...chartValues) : null;
  const up = (change ?? 0) >= 0;

  async function remove(item: Saved) {
    try {
      await apiRequest(item.isCustom ? `/user/market-data/custom-instruments/${encodeURIComponent(item.id)}` : `/user/market-data/watchlist/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      setSaved((list) => list.filter((entry) => entry.id !== item.id));
      onRemoved(item.symbol);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update your watchlist."); }
  }
  async function addToWatchlist() {
    if (!addId) return;
    try {
      const res = await apiRequest<{ data: Saved[] }>("/user/market-data/watchlist", { method: "POST", body: JSON.stringify({ instrumentId: addId }) });
      setSaved(res.data ?? []); setSelectedId(addId); setAddId("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to add this instrument."); }
  }
  const available = ticker.filter((t) => !t.isCustom && !items.some((i) => i.id === t.id));

  const context = selectedLive && livePrice?.value != null
    ? `${selectedLive.name || selectedLive.symbol} (${selectedLive.symbol}) is at ${formatNumber(livePrice.value)} ${livePrice.unit}${change != null ? `, ${change >= 0 ? "+" : ""}${change.toFixed(2)}% over the last ${period}` : ""}${low != null && high != null ? `, range ${formatNumber(low)}–${formatNumber(high)} ${livePrice.unit}` : ""}.`
    : "";
  const selectedPairContext: PairChartInstrument | undefined = selectedLive?.kind === "PAIR" ? {
    id: selectedLive.id,
    symbol: selectedLive.symbol,
    market: selectedLive.market,
    kind: "PAIR",
    baseCurrency: selectedLive.baseCurrency,
    quoteCurrency: selectedLive.quoteCurrency,
    lastPrice: selectedLive.lastPrice,
    priceUpdatedAt: selectedLive.priceUpdatedAt,
  } : undefined;
  const ask = (text: string) => onAsk(`${text}${context ? `\n\nLive data: ${context}` : ""}`, selectedPairContext);
  const prompts = selectedLive ? [
    `Analyze ${selectedLive.symbol} using its live market data.`,
    `What is driving ${selectedLive.symbol} right now?`,
    `Key support and resistance levels to watch for ${selectedLive.symbol}.`,
    `Risk checklist before trading ${selectedLive.symbol}.`,
  ] : [];
  function submitQuestion(e: FormEvent) { e.preventDefault(); if (question.trim().length >= 3) { ask(question.trim()); setQuestion(""); } }

  // Scroll one card at a time; preserve the existing market items and actions.
  function scrollWatchlist(direction: -1 | 1) {
    const track = watchlistScrollRef.current;
    if (!track) return;
    const firstCard = track.querySelector<HTMLElement>(".finance-user-ticker-card");
    const step = (firstCard?.getBoundingClientRect().width ?? track.clientWidth / 4) + 12;
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  return <section className="finance-panel finance-watchlist-page" aria-label="Your watchlist">
    <div className="finance-panel-header">
      <div><span className="finance-kicker">PERSONAL TRACKING</span><h2>Your watchlist</h2></div>
      <span className="finance-ticker-live"><i/> {updatedAt ? `Live · ${updatedAt.toLocaleTimeString()} · in ${selectedCurrency}` : "Connecting…"}</span>
    </div>
    {error && <p className="finance-chart-warning" role="alert">{error}</p>}

    {available.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <select style={{ flex: "0 1 340px", minWidth: 200 }} aria-label="Add a live market to your watchlist" value={addId} onChange={(event) => setAddId(event.target.value)}>
        <option value="">Add from live markets…</option>
        {available.map((t) => <option key={t.id} value={t.id}>{t.name || t.symbol} ({t.symbol})</option>)}
      </select>
      <button type="button" className="finance-outline-button" disabled={!addId} onClick={() => void addToWatchlist()}><Plus size={15}/> Add to watchlist</button>
    </div>}

    {items.length ? <>
      <div className="finance-ticker-carousel finance-watchlist-carousel" aria-label="Scroll through watchlist markets">
        <button type="button" className="finance-ticker-arrow" aria-label="Scroll to previous watchlist markets" aria-controls="finance-watchlist-card-track" onClick={() => scrollWatchlist(-1)}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <div className="finance-user-ticker-list finance-watchlist-card-track" id="finance-watchlist-card-track" ref={watchlistScrollRef}>
        {items.map((item) => {
          const live = liveOf(item);
          const price = live ? convert(live.lastPrice, live.priceUnit) : null;
          const pct = live?.percentChange24h ?? null;
          const isUp = (pct ?? 0) >= 0;
          return <div role="button" tabIndex={0} aria-pressed={item.id === selectedId} key={item.id}
            className={`finance-user-ticker-card ${item.id === selectedId ? "is-selected-card" : ""} ${live && live.freshness !== "FRESH" ? "is-stale-card" : ""}`}
            onClick={() => setSelectedId(item.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedId(item.id); } }}>
            <span className="finance-tk-top"><span className="finance-tk-name"><strong>{live?.name || item.name || item.symbol}</strong><small>{item.symbol}{live ? ` · ${live.kind === "PAIR" ? "Pair" : "Single"} · in ${price?.unit ?? selectedCurrency}` : ""}{item.isCustom ? " · Mine" : ""}</small></span>
              <span className={`finance-change ${pct == null ? "" : isUp ? "is-up" : "is-down"}`}>{pct == null ? "—" : <>{isUp ? <ArrowUpRight size={13}/> : <ArrowDownRight size={13}/>}{`${isUp ? "+" : ""}${pct.toFixed(2)}%`}</>}</span></span>
            <span className="finance-tk-body"><b>{price?.value != null ? formatNumber(price.value) : loaded ? "No price" : "…"}</b><Spark points={live?.spark ?? []} up={isUp}/></span>
            {live && live.freshness !== "FRESH" && <em className="finance-tk-flag">{live.freshness === "STALE" ? "Delayed price" : "No price yet"}</em>}
            <span style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <button type="button" className="finance-outline-button" onClick={(e) => { e.stopPropagation(); onSetAlert(item.symbol); }}><Bell size={13}/> Set alert</button>
              <button type="button" className="finance-outline-button" aria-label={`Remove ${item.symbol} from watchlist`} onClick={(e) => { e.stopPropagation(); void remove(item); }}><Star size={13} fill="currentColor"/> Remove</button>
            </span>
          </div>;
        })}
        </div>
        <button type="button" className="finance-ticker-arrow" aria-label="Scroll to next watchlist markets" aria-controls="finance-watchlist-card-track" onClick={() => scrollWatchlist(1)}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>

      {selectedItem && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 16, marginTop: 16 }}>
        <div className="finance-panel" style={{ minWidth: 0 }}>
          <div className="finance-panel-header">
            <div><span className="finance-kicker">LIVE CHART</span><h2>{selectedLive?.name || selectedItem.name || selectedItem.symbol}</h2></div>
            <button type="button" className="finance-outline-button" onClick={() => onSetAlert(selectedItem.symbol)}><Bell size={14}/> Set alert</button>
          </div>
          <div className="finance-quote-row">
            <div className="finance-large-quote">{livePrice?.value != null ? formatNumber(livePrice.value) : "—"}<small className="finance-unit">{livePrice?.unit ?? selectedCurrency}</small></div>
            <span className="finance-demo-caption"><span className={`finance-change ${change == null ? "" : up ? "is-up" : "is-down"}`}>{change == null ? "—" : `${up ? "+" : ""}${change.toFixed(2)}%`}</span><span className="finance-ticker-live"><i/> {selectedLive?.freshness === "FRESH" ? "LIVE" : selectedLive?.freshness === "STALE" ? "Delayed" : "No price"}</span></span>
          </div>
          <div className="finance-chart-periods">{periods.map((p) => <button type="button" key={p.value} className={period === p.value ? "is-active" : ""} onClick={() => setPeriod(p.value)}>{p.label}</button>)}</div>
          <div className="finance-large-chart">{chartLoading ? <p className="finance-chart-loading">Loading live prices…</p> : <BigChart points={chartValues} times={chartTimes} unit={livePrice?.unit ?? selectedCurrency} rising={up}/>}</div>
          {selectedPairContext && <FxPairExchangeRateChart instrument={selectedPairContext} range={period} showRangeControls={false} />}
          {chartError && <p className="finance-chart-warning">Live candles unavailable right now: {chartError}</p>}
          {low != null && high != null && <div className="finance-chart-stats"><span>Low <b>{formatNumber(low)} {livePrice?.unit}</b></span><span>High <b>{formatNumber(high)} {livePrice?.unit}</b></span><span>Change <b className={up ? "is-up" : "is-down"}>{change == null ? "—" : `${up ? "+" : ""}${change.toFixed(2)}%`}</b></span><span>Priced in <b>{livePrice?.unit ?? selectedCurrency}</b></span></div>}
        </div>

        <div className="finance-panel" style={{ minWidth: 0 }}>
          <div className="finance-panel-header"><div><span className="finance-kicker">AI INSIGHTS</span><h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><Sparkles size={18}/> Ask about {selectedItem.symbol}</h2></div></div>
          <p className="finance-side-helper">{context || "Waiting for a live price…"}</p>
          <div style={{ display: "grid", gap: 8 }}>
            {prompts.map((text) => <button key={text} type="button" className="finance-quick-link" onClick={() => ask(text)}><span><strong>{text}</strong></span><ArrowRight size={15}/></button>)}
          </div>
          <form className="finance-ask-form" onSubmit={submitQuestion} style={{ marginTop: 12 }}>
            <label className="sr-only" htmlFor="watchlist-ai-question">Ask AI about {selectedItem.symbol}</label>
            <input id="watchlist-ai-question" value={question} maxLength={2000} onChange={(e) => setQuestion(e.target.value)} placeholder={`Ask anything about ${selectedItem.symbol}…`}/>
            <button type="submit" disabled={question.trim().length < 3} aria-label="Ask Trader Bridge"><ArrowRight size={18}/></button>
          </form>
        </div>
      </div>}
    </> : <div className="finance-empty-watchlist"><BookmarkPlus size={21}/><p>{loadingSaved ? "Loading your watchlist…" : "Your watchlist is empty. Add a live market above, or star one in Overview → Explore markets."}</p></div>}
    <button className="finance-side-action" type="button" onClick={onOpenOverview}>Open market overview <ArrowRight size={15}/></button>
  </section>;
}
