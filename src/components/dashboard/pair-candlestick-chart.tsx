"use client";

/* TWAI_V22_PAIR_OHLC_CANDLE_CHART: additive real-provider OHLC candlestick view. */

import { useEffect, useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { apiRequest } from "@/services/api-client";
import "./pair-candlestick-chart.css";

type Market = "FOREX" | "CRYPTO";
type Range = "24h" | "7d" | "30d";
type CandlePoint = { time: string | number; open: number; high: number; low: number; close: number };
type ChartPayload = { points?: CandlePoint[]; source?: string; providerError?: string; currency?: string; stale?: boolean; sampleCount?: number };
type Props = { instrumentId: string; pair: string; market: Market; range: Range; currency: string };
type ViewWindow = { start: number; end: number };

const W = 1000, H = 360, LEFT = 18, RIGHT = 112, TOP = 20, BOTTOM = 310;
const PLOT_W = W - LEFT - RIGHT, PLOT_H = BOTTOM - TOP;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const SOURCE_LABELS: Record<string, string> = {
  BINANCE: "Binance OHLC",
  BINANCE_DERIVED: "Binance · derived reference leg",
  TWELVEDATA: "Twelve Data OHLC",
  YAHOO: "Yahoo Finance OHLC",
};

function priceText(value: number, market: Market): string {
  if (!Number.isFinite(value)) return "—";
  const digits = market === "FOREX" ? (Math.abs(value) < 1 ? 6 : 5) : (Math.abs(value) < 1 ? 6 : 3);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value);
}

function timeText(value: string | number, range: Range): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Time unavailable";
  return range === "24h"
    ? date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit" });
}

function isRealOhlcSource(source: string): boolean {
  return Boolean(source) && !["STORED", "FIXED", "FX_DERIVED", "NONE", "DERIVED_LATEST"].includes(source.toUpperCase());
}

export function PairCandlestickChart({ instrumentId, pair, market, range, currency }: Props) {
  const clipId = `twai-pair-candle-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [points, setPoints] = useState<CandlePoint[]>([]);
  const [source, setSource] = useState("");
  const [unit, setUnit] = useState(currency);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [view, setView] = useState<ViewWindow>({ start: 0, end: 1 });
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [crosshairY, setCrosshairY] = useState<number | null>(null);
  const dragRef = useRef<{ pointerId: number; x: number; start: number; end: number } | null>(null);

  useEffect(() => {
    if (!instrumentId) { setPoints([]); setLoading(false); return; }
    let active = true;
    let busy = false;
    const pollMs = market === "CRYPTO" ? 10_000 : range === "24h" ? 60_000 : 300_000;
    const load = async (initial: boolean) => {
      if (busy) return;
      busy = true;
      if (initial) setLoading(true);
      try {
        const result = await apiRequest<{ success?: boolean; data?: ChartPayload }>(
          `/user/market-data/chart/${encodeURIComponent(instrumentId)}?range=${range}&currency=${encodeURIComponent(currency)}`
        );
        if (!active) return;
        const data = result.data ?? {};
        const rawSource = String(data.source ?? "");
        const valid = (Array.isArray(data.points) ? data.points : []).filter((p): p is CandlePoint => {
          const time = new Date(p.time).getTime();
          const values = [p?.open, p?.high, p?.low, p?.close].map(Number);
          return Number.isFinite(time) && values.every(Number.isFinite) && values.every((v) => v > 0)
            && Number(p.high) >= Math.max(Number(p.open), Number(p.close))
            && Number(p.low) <= Math.min(Number(p.open), Number(p.close));
        }).sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
        if (isRealOhlcSource(rawSource) && valid.length >= 2) {
          setPoints(valid);
          setSource(rawSource);
          setUnit(data.currency || currency);
          setStale(Boolean(data.stale));
          setError(data.providerError || "");
          setCheckedAt(Date.now());
        } else {
          setStale(true);
          setError(data.providerError || (rawSource === "STORED"
            ? "The backend only has stored price samples for this pair; it has not returned genuine OHLC candles yet."
            : "The configured provider has not returned enough genuine OHLC candles for this pair."));
          setCheckedAt(Date.now());
        }
      } catch (e) {
        if (active) {
          setStale(true);
          setError(e instanceof Error ? e.message : "Unable to load provider candlesticks.");
          setCheckedAt(Date.now());
        }
      } finally {
        busy = false;
        if (active && initial) setLoading(false);
      }
    };
    setLoading(true);
    setPoints([]);
    setSource("");
    setStale(false);
    setError("");
    setView({ start: 0, end: 1 });
    setHoverIndex(null);
    void load(true);
    const timer = window.setInterval(() => { if (!document.hidden) void load(false); }, pollMs);
    return () => { active = false; window.clearInterval(timer); };
  }, [instrumentId, market, range, currency]);

  const total = points.length;
  const from = total > 1 ? clamp(Math.floor(view.start * (total - 1)), 0, total - 2) : 0;
  const to = total > 1 ? clamp(Math.ceil(view.end * (total - 1)) + 1, from + 2, total) : total;
  const visible = useMemo(() => points.slice(from, to), [points, from, to]);
  const bounds = useMemo(() => {
    if (!visible.length) return { min: 0, max: 1, mapY: (_v: number) => BOTTOM };
    const low = Math.min(...visible.map((p) => p.low));
    const high = Math.max(...visible.map((p) => p.high));
    const spread = high - low;
    const pad = spread > 0 ? spread * 0.08 : Math.max(Math.abs(high) * 0.001, 0.000001);
    const min = low - pad, max = high + pad;
    return { min, max, mapY: (v: number) => TOP + ((max - v) / (max - min)) * PLOT_H };
  }, [visible]);
  const currentIndex = hoverIndex != null && hoverIndex >= from && hoverIndex < to ? hoverIndex : total - 1;
  const current = total > 0 ? points[currentIndex] : null;
  const zoomLevel = total > 1 ? Math.max(1, Math.round(1 / Math.max(0.01, view.end - view.start))) : 1;
  const visibleCount = visible.length;

  const zoomAt = (factor: number, anchor = 0.5) => {
    const span = view.end - view.start;
    const minSpan = total > 1 ? Math.min(1, Math.max(5 / (total - 1), 0.025)) : 1;
    const nextSpan = clamp(span * factor, minSpan, 1);
    const anchorValue = view.start + clamp(anchor, 0, 1) * span;
    const nextStart = clamp(anchorValue - clamp(anchor, 0, 1) * nextSpan, 0, 1 - nextSpan);
    setView({ start: nextStart, end: nextStart + nextSpan });
  };
  const reset = () => { setView({ start: 0, end: 1 }); setHoverIndex(null); };

  const pointerFraction = (clientX: number, node: SVGSVGElement) => {
    const rect = node.getBoundingClientRect();
    const localX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    return clamp((localX - LEFT) / PLOT_W, 0, 1);
  };
  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (total < 3) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, start: view.start, end: view.end };
  };
  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const xPx = ((event.clientX - rect.left) / Math.max(1, rect.width)) * W;
    const yPx = ((event.clientY - rect.top) / Math.max(1, rect.height)) * H;
    const fraction = clamp((xPx - LEFT) / PLOT_W, 0, 1);
    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId && (event.buttons & 1) === 1) {
      const delta = ((event.clientX - drag.x) / Math.max(1, rect.width)) * (W / PLOT_W) * (drag.end - drag.start);
      const span = drag.end - drag.start;
      const start = clamp(drag.start - delta, 0, 1 - span);
      setView({ start, end: start + span });
      return;
    }
    if (total > 1 && xPx >= LEFT && xPx <= LEFT + PLOT_W) {
      const index = from + Math.round(fraction * Math.max(0, visibleCount - 1));
      setHoverIndex(clamp(index, from, Math.max(from, to - 1)));
      setCrosshairY(clamp(yPx, TOP, BOTTOM));
    }
  };
  const handlePointerUp = () => { dragRef.current = null; };
  const handleWheel = (event: ReactWheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    zoomAt(event.deltaY < 0 ? 0.82 : 1.22, pointerFraction(event.clientX, event.currentTarget));
  };

  const candleWidth = visibleCount > 0 ? clamp((PLOT_W / visibleCount) * 0.58, 2.4, 12) : 5;
  const yTicks = Array.from({ length: 5 }, (_, i) => bounds.max - ((bounds.max - bounds.min) * i) / 4);
  const xTicks = [0, 1, 2, 3, 4].map((i) => visible.length > 1 ? visible[Math.round((visible.length - 1) * i / 4)] : visible[0]).filter(Boolean) as CandlePoint[];
  const sourceLabel = SOURCE_LABELS[source] ?? source;
  const refreshLabel = checkedAt ? new Date(checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";

  return <section className="pair-candle-card" aria-label={`Live ${pair} candlestick chart`}>
    <div className="pair-candle-heading">
      <div className="pair-candle-title">
        <span className="pair-candle-kicker">NEW · PROVIDER OHLC</span>
        <strong>{pair} · Live candlestick chart</strong>
        <small>Actual pair open, high, low and close · {unit || currency}</small>
      </div>
      <div className="pair-candle-actions">
        <span className={`pair-candle-status ${stale ? "is-stale" : "is-live"}`}><i/>{stale ? "Last known / waiting" : "Provider feed"}</span>
        <div className="pair-candle-zoom" role="group" aria-label="Candlestick zoom controls">
          <button type="button" onClick={() => zoomAt(1.28)} disabled={view.start === 0 && view.end === 1} aria-label="Zoom out"><Minus size={14}/></button>
          <small>{zoomLevel.toFixed(1)}×</small>
          <button type="button" onClick={() => zoomAt(0.78)} disabled={total < 6 || view.end - view.start <= Math.max(0.025, 5 / Math.max(1, total - 1))} aria-label="Zoom in"><Plus size={14}/></button>
          <button type="button" onClick={reset} aria-label="Reset chart"><RotateCcw size={13}/></button>
        </div>
      </div>
    </div>

    {current && <div className="pair-candle-readout">
      <span className="pair-candle-readout-time">{timeText(current.time, range)}</span>
      <span>O <b>{priceText(current.open, market)}</b></span>
      <span>H <b className="is-up">{priceText(current.high, market)}</b></span>
      <span>L <b className="is-down">{priceText(current.low, market)}</b></span>
      <span>C <b>{priceText(current.close, market)}</b></span>
      <span className={current.close >= current.open ? "is-up" : "is-down"}>{current.close >= current.open ? "Bullish" : "Bearish"}</span>
    </div>}

    <div className="pair-candle-plot-wrap">
      {loading && !points.length ? <div className="pair-candle-message">Loading provider OHLC candles for {pair}…</div>
        : !points.length ? <div className="pair-candle-message">{error || `No genuine OHLC candles are available for ${pair}.`}</div>
        : <svg className="pair-candle-plot" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${pair} open high low close candlestick chart`} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onPointerLeave={() => { if (!dragRef.current) { setHoverIndex(null); setCrosshairY(null); } }} onWheel={handleWheel}>
          <defs><clipPath id={clipId}><rect x={LEFT} y={TOP} width={PLOT_W} height={PLOT_H}/></clipPath></defs>
          {yTicks.map((v, i) => <g key={`y-${i}`}>
            <line x1={LEFT} x2={LEFT + PLOT_W} y1={bounds.mapY(v)} y2={bounds.mapY(v)} className="pair-candle-grid"/>
            <text x={LEFT + PLOT_W + 12} y={bounds.mapY(v) + 3} className="pair-candle-axis">{priceText(v, market)}</text>
          </g>)}
          <g clipPath={`url(#${clipId})`}>
            {visible.map((candle, i) => {
              const x = LEFT + ((i + 0.5) / Math.max(1, visibleCount)) * PLOT_W;
              const up = candle.close >= candle.open;
              const yOpen = bounds.mapY(candle.open), yClose = bounds.mapY(candle.close);
              const top = Math.min(yOpen, yClose), bodyHeight = Math.max(1.6, Math.abs(yClose - yOpen));
              const color = up ? "#32d583" : "#ff647a";
              return <g key={`${new Date(candle.time).getTime()}-${i}`}>
                <line x1={x} x2={x} y1={bounds.mapY(candle.high)} y2={bounds.mapY(candle.low)} stroke={color} strokeWidth="1.35" vectorEffect="non-scaling-stroke"/>
                <rect x={x - candleWidth / 2} y={top} width={candleWidth} height={bodyHeight} rx="0.7" fill={color} stroke={color} strokeWidth="0.8" vectorEffect="non-scaling-stroke"/>
              </g>;
            })}
            {visible.length > 0 && <line x1={LEFT} x2={LEFT + PLOT_W} y1={bounds.mapY(visible[visible.length - 1].close)} y2={bounds.mapY(visible[visible.length - 1].close)} className="pair-candle-last-line"/>}
            {hoverIndex != null && hoverIndex >= from && hoverIndex < to && <>
              <line x1={LEFT + (((hoverIndex - from) + 0.5) / Math.max(1, visibleCount)) * PLOT_W} x2={LEFT + (((hoverIndex - from) + 0.5) / Math.max(1, visibleCount)) * PLOT_W} y1={TOP} y2={BOTTOM} className="pair-candle-crosshair"/>
              {crosshairY != null && <line x1={LEFT} x2={LEFT + PLOT_W} y1={crosshairY} y2={crosshairY} className="pair-candle-crosshair"/>}
            </>}
          </g>
          {xTicks.map((p, i) => <text key={`x-${i}`} x={LEFT + (i / 4) * PLOT_W} y={H - 18} className="pair-candle-axis" textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}>{range === "24h" ? new Date(p.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : new Date(p.time).toLocaleDateString([], { month: "short", day: "numeric" })}</text>)}
        </svg>}
    </div>

    <div className="pair-candle-footer">
      <span>{sourceLabel || "Waiting for provider source"}{points.length ? ` · ${points.length} OHLC candles` : ""} · checked {refreshLabel}</span>
      <span>Wheel to zoom · drag to pan · reset to fit</span>
    </div>
    {error && points.length > 0 && <p className="pair-candle-warning">Showing the last valid provider candles. Latest refresh: {error}</p>}
    {!points.length && !loading && error && <p className="pair-candle-warning">No fallback line data is converted into candles. The provider must supply real OHLC values.</p>}
  </section>;
}
