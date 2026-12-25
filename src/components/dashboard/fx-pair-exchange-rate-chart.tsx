"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/services/api-client";
import { formatNumber } from "@/lib/fx";
import "./fx-pair-exchange-rate-chart.css";

export type PairChartRange = "24h" | "7d" | "30d";
export type PairChartInstrument = {
  id: string;
  symbol: string;
  market: "FOREX" | "CRYPTO";
  kind?: "PAIR";
  baseCurrency?: string | null;
  quoteCurrency?: string | null;
  lastPrice?: number | null;
  priceUpdatedAt?: string | null;
};

type ApiPoint = { time: string; close: number | string };
type ChartResponse = {
  success?: boolean;
  data?: {
    points?: ApiPoint[];
    currency?: string;
    source?: string;
    providerError?: string;
    stale?: boolean;
  };
};

type Props = {
  instrument: PairChartInstrument;
  range?: PairChartRange;
  onRangeChange?: (range: PairChartRange) => void;
  showRangeControls?: boolean;
  compact?: boolean;
};

type CachedPairChart = { at: number; data: ChartResponse };
const pairChartHistoryCache = new Map<string, CachedPairChart>();
const pairChartHistoryInFlight = new Map<string, Promise<ChartResponse>>();

/** Shared chart-history request for the visible chart and AI analysis. */
export async function loadPairChartHistory(
  instrumentId: string,
  market: PairChartInstrument["market"],
  range: PairChartRange,
  currency: string
): Promise<ChartResponse> {
  const key = `${instrumentId}:${range}:${currency.toUpperCase()}`;
  const now = Date.now();
  const cached = pairChartHistoryCache.get(key);
  const normalTtl = market === "CRYPTO" ? 45_000 : 120_000;
  if (cached && now - cached.at < normalTtl) return cached.data;
  const pending = pairChartHistoryInFlight.get(key);
  if (pending) return pending;

  const request = apiRequest<ChartResponse>(
    `/user/market-data/chart/${encodeURIComponent(instrumentId)}?range=${range}&currency=${encodeURIComponent(currency)}`
  ).then((response) => {
    pairChartHistoryCache.set(key, { at: Date.now(), data: response });
    return response;
  }).catch((error) => {
    const previousEntry = pairChartHistoryCache.get(key);
    const previous = previousEntry?.data;
    if (previousEntry && Date.now() - previousEntry.at <= 30 * 60_000 && previous?.data?.points && previous.data.points.length > 1) {
      return {
        ...previous,
        data: {
          ...previous.data,
          stale: true,
          providerError: "Live history is temporarily rate-limited; showing the last successful chart data."
        }
      };
    }
    throw error;
  }).finally(() => {
    if (pairChartHistoryInFlight.get(key) === request) pairChartHistoryInFlight.delete(key);
  });
  pairChartHistoryInFlight.set(key, request);
  return request;
}

const ranges: { label: string; value: PairChartRange }[] = [
  { label: "24H", value: "24h" },
  { label: "7D", value: "7d" },
  { label: "30D", value: "30d" },
];

function pairCurrencies(instrument: PairChartInstrument) {
  const raw = instrument.symbol.toUpperCase().replace(/\s+/g, "");
  const pieces = raw.split("/").filter(Boolean);
  const knownQuoteSuffixes = ["USDT", "USDC", "INR", "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "AED", "CNY", "BTC", "ETH"];
  const suffix = knownQuoteSuffixes.find((code) => raw.endsWith(code) && raw.length > code.length);
  const base = (instrument.baseCurrency || pieces[0] || (suffix ? raw.slice(0, -suffix.length) : raw.slice(0, 3))).toUpperCase();
  const quote = (instrument.quoteCurrency || pieces[1] || suffix || "USD").toUpperCase();
  return { base, quote, symbol: `${base}/${quote}` };
}

function formatRate(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: value < 1 ? 4 : 2,
      maximumFractionDigits: value < 1 ? 6 : 4,
    }).format(value);
  } catch {
    return `${formatNumber(value)} ${currency}`;
  }
}

function formatAxisTime(value: string, range: PairChartRange) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return range === "24h"
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function FxPairExchangeRateChart({ instrument, range, onRangeChange, showRangeControls = true, compact = false }: Props) {
  const [internalRange, setInternalRange] = useState<PairChartRange>("24h");
  const activeRange = range ?? internalRange;
  const setRange = onRangeChange ?? setInternalRange;
  const [points, setPoints] = useState<{ time: string; value: number }[]>([]);
  const [currency, setCurrency] = useState("");
  const [source, setSource] = useState("");
  const [providerError, setProviderError] = useState("");
  const [isStale, setIsStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const { base, quote, symbol } = useMemo(() => pairCurrencies(instrument), [instrument]);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let lastRequestAt = 0;
    const minimumRefreshMs = instrument.market === "CRYPTO" ? 45_000 : 120_000;
    const load = async (force = false) => {
      const now = Date.now();
      if (inFlight || (!force && now - lastRequestAt < minimumRefreshMs)) return;
      inFlight = true;
      lastRequestAt = now;
      try {
        const result = await loadPairChartHistory(instrument.id, instrument.market, activeRange, quote);
        if (!active) return;
        const history = (result.data?.points ?? [])
          .map((point) => ({ time: point.time, value: Number(point.close) }))
          .filter((point) => Number.isFinite(point.value) && point.value > 0 && Number.isFinite(new Date(point.time).getTime()))
          .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
        setPoints(history);
        setCurrency(result.data?.currency || quote);
        setSource(result.data?.source || "");
        setProviderError(result.data?.providerError || "");
        setIsStale(Boolean(result.data?.stale));
      } catch (error) {
        if (!active) return;
        setProviderError(error instanceof Error ? error.message : "Pair history is temporarily unavailable.");
        setIsStale(true);
      } finally {
        inFlight = false;
        if (active) setLoading(false);
      }
    };
    void load(true);
    const timer = window.setInterval(() => { if (!document.hidden) void load(false); }, instrument.market === "CRYPTO" ? 60_000 : 180_000);
    const refresh = () => { if (!document.hidden) void load(false); };
    window.addEventListener("focus", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [instrument.id, instrument.market, activeRange, quote]);

  const chartPoints = useMemo(() => {
    const next = [...points];
    if (instrument.lastPrice != null && instrument.lastPrice > 0 && instrument.priceUpdatedAt) {
      const latestAt = new Date(instrument.priceUpdatedAt).getTime();
      const historyAt = next.length ? new Date(next[next.length - 1].time).getTime() : 0;
      if (Number.isFinite(latestAt) && latestAt > historyAt) next.push({ time: instrument.priceUpdatedAt, value: instrument.lastPrice });
    }
    return next;
  }, [points, instrument.lastPrice, instrument.priceUpdatedAt]);

  const chart = useMemo(() => {
    if (!chartPoints.length) return null;
    // Compact charts use their own viewBox rather than squeezing the wide chart.
    const width = compact ? 320 : 820;
    const height = compact ? 154 : 330;
    const left = compact ? 64 : 88;
    const right = compact ? 10 : 20;
    const top = compact ? 10 : 20;
    const bottom = compact ? 25 : 36;
    const values = chartPoints.map((point) => point.value);
    const low = Math.min(...values);
    const high = Math.max(...values);
    const pad = (high - low) * 0.12 || Math.max(Math.abs(high) * 0.001, 0.00001);
    const min = Math.max(0, low - pad);
    const max = high + pad;
    const spread = max - min || 1;
    const x = (index: number) => left + index * (width - left - right) / Math.max(1, chartPoints.length - 1);
    const y = (value: number) => top + (max - value) / spread * (height - top - bottom);
    const tickCount = compact ? 3 : 5;
    const ticks = Array.from({ length: tickCount }, (_, index) => max - (spread * index) / (tickCount - 1));
    const segments = chartPoints.slice(1).map((point, index) => ({
      key: `${index}-${point.time}`,
      d: `M ${x(index).toFixed(2)} ${y(chartPoints[index].value).toFixed(2)} L ${x(index + 1).toFixed(2)} ${y(point.value).toFixed(2)}`,
      rising: point.value >= chartPoints[index].value,
    }));
    const labelIndexes = [...new Set([0, Math.floor((chartPoints.length - 1) / 2), chartPoints.length - 1])];
    return { width, height, left, right, top, bottom, min, max, x, y, ticks, segments, labelIndexes };
  }, [chartPoints, compact]);

  const hovered = hoverIndex == null ? null : chartPoints[Math.min(chartPoints.length - 1, Math.max(0, hoverIndex))];
  const yAxisLabel = `${quote} per ${base}${quote === "INR" ? " (₹)" : quote === "USD" ? " ($)" : ""}`;
  const latest = chartPoints.length ? chartPoints[chartPoints.length - 1].value : instrument.lastPrice ?? null;
  const change = chartPoints.length > 1 && chartPoints[0].value > 0 ? ((chartPoints[chartPoints.length - 1].value - chartPoints[0].value) / chartPoints[0].value) * 100 : null;

  return <section className={`fx-pair-rate-card${compact ? " fx-pair-rate-card--compact" : ""}`} aria-label={`${symbol} exchange rate chart`}>
    <div className="fx-pair-rate-header">
      <div>
        {!compact && <span className="fx-pair-rate-kicker">PAIR EXCHANGE RATE</span>}
        <h3>{symbol}{!compact && <span> · {base} to {quote}</span>}</h3>
        {compact ? <p>{yAxisLabel}</p> : <p>X-axis: Date / Time <i /> Y-axis: {yAxisLabel}</p>}
      </div>
      <div className="fx-pair-rate-headline">
        <strong>{latest == null ? "—" : formatRate(latest, currency || quote)}</strong>
        {change != null && <span className={change >= 0 ? "is-up" : "is-down"}>{change >= 0 ? "+" : ""}{change.toFixed(2)}%</span>}
      </div>
    </div>
    {showRangeControls && <div className="fx-pair-rate-periods" aria-label="Pair chart period">
      {ranges.map((item) => <button key={item.value} type="button" className={activeRange === item.value ? "is-active" : ""} onClick={() => setRange(item.value)}>{item.label}</button>)}
    </div>}
    {isStale && points.length > 1 && <div className="fx-pair-rate-stale-note" role="status">Showing last available data while the market-data provider cools down.</div>}
    {loading ? <div className="fx-pair-rate-empty">Loading {symbol} historical rates…</div> : chartPoints.length < 2 || !chart ? (
      <div className="fx-pair-rate-empty">Historical exchange-rate data is not available for this pair and period.{providerError ? ` ${providerError}` : ""}</div>
    ) : <div className="fx-pair-rate-plot-wrap">
      {!compact && <div className="fx-pair-rate-y-title">{yAxisLabel}</div>}
      <div className="fx-pair-rate-plot-area">
        <svg className="fx-pair-rate-svg" viewBox={`0 0 ${chart.width} ${chart.height}`} preserveAspectRatio="none" role="img" aria-label={`${symbol} exchange rate over time, quoted as ${yAxisLabel}`} onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const relative = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
          const plotX = relative * chart.width;
          const nearest = Math.round((plotX - chart.left) / (chart.width - chart.left - chart.right) * (chartPoints.length - 1));
          setHoverIndex(Math.max(0, Math.min(chartPoints.length - 1, nearest)));
        }} onPointerLeave={() => setHoverIndex(null)}>
          {chart.ticks.map((tick, index) => <g key={index}>
            <line x1={chart.left} x2={chart.width - chart.right} y1={chart.y(tick)} y2={chart.y(tick)} className="fx-pair-rate-grid" />
            <text x={chart.left - (compact ? 6 : 12)} y={chart.y(tick) + 4} className="fx-pair-rate-y-label" textAnchor="end">{formatNumber(tick)}</text>
          </g>)}
          {chart.segments.map((segment) => <path key={segment.key} d={segment.d} className={segment.rising ? "is-rising" : "is-falling"} />)}
          {hovered && <g>
            <line x1={chart.x(hoverIndex ?? 0)} x2={chart.x(hoverIndex ?? 0)} y1={chart.top} y2={chart.height - chart.bottom} className="fx-pair-rate-crosshair" />
            <circle cx={chart.x(hoverIndex ?? 0)} cy={chart.y(hovered.value)} r={compact ? 3.5 : 5} className="fx-pair-rate-point" />
          </g>}
          {chart.labelIndexes.map((index) => <text key={index} x={chart.x(index)} y={chart.height - 9} className="fx-pair-rate-x-label" textAnchor={index === 0 ? "start" : index === chartPoints.length - 1 ? "end" : "middle"}>{formatAxisTime(chartPoints[index].time, activeRange)}</text>)}
        </svg>
        {hovered && <div className="fx-pair-rate-tooltip" style={{ left: `clamp(76px, ${(chart.x(hoverIndex ?? 0) / chart.width) * 100}%, calc(100% - 76px))` }}>
          <strong>{formatRate(hovered.value, currency || quote)}</strong>
          <span>{new Date(hovered.time).toLocaleString()}</span>
        </div>}
      </div>
      <div className="fx-pair-rate-legend">{!compact && <span><i /> {symbol} · {quote} per {base}</span>}<span>{source || "Historical market data"}</span></div>
    </div>}
  </section>;
}
