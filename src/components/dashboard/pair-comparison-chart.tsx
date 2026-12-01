"use client";

/* TWAI_V19_PAIR_LIVE_TRACKING: real live-tail updates, pointer price tracking, truthful source gaps, anchored zoom. */

import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { formatNumber } from "@/lib/fx";
import "./pair-comparison-chart.css";

export type PairChartLeg = {
  asset: string;
  role: "BASE" | "QUOTE";
  unit: string;
  price: number | null;
  percentChange: number | null;
  points: number[];
  source: string;
  error?: string;
};

type ConvertedAmount = { value: number | null; unit: string };
type Props = {
  legs: PairChartLeg[];
  loading: boolean;
  pair: string;
  selectedCurrency: string;
  range?: string;
  convert: (value: number | string | null | undefined, currency: string) => ConvertedAmount;
};

type Series = {
  leg: PairChartLeg;
  values: number[];
  rawValues: number[];
  color: string;
  colorClass: string;
  flat: boolean;
};

const WIDTH = 1040;
const HEIGHT = 360;
const PAD = { top: 22, right: 20, bottom: 42, left: 70 };
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function resample(values: number[], count: number): number[] {
  if (count <= 0 || values.length === 0) return [];
  if (values.length === count) return values;
  if (values.length === 1) return [...values];
  return Array.from({ length: count }, (_, index) => {
    const position = (index * (values.length - 1)) / Math.max(1, count - 1);
    const left = Math.floor(position);
    const right = Math.min(values.length - 1, left + 1);
    const fraction = position - left;
    return values[left] + (values[right] - values[left]) * fraction;
  });
}

function withLiveTail(history: number[], livePrice: number | null): number[] {
  const values = (history ?? []).filter((value) => Number.isFinite(value) && value > 0).slice(-420);
  if (livePrice == null || !Number.isFinite(livePrice) || livePrice <= 0 || values.length === 0) return values;
  const last = values[values.length - 1];
  const tolerance = Math.max(Math.abs(last) * 1e-9, 1e-10);
  if (Math.abs(livePrice - last) > tolerance) values.push(livePrice);
  else values[values.length - 1] = livePrice;
  return values.slice(-420);
}

function signedPercent(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function priceLabel(value: number | null, unit: string): string {
  return value == null || !Number.isFinite(value) ? `— ${unit}` : `${formatNumber(value)} ${unit}`;
}

function timeLabel(value: Date | null): string {
  return value ? value.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "Waiting for feed";
}

export function PairComparisonChart({ legs, loading, pair, selectedCurrency, range, convert }: Props) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(0);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [feedReceivedAt, setFeedReceivedAt] = useState<Date | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startPan: number } | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan(0);
    setHoverIndex(null);
  }, [pair, selectedCurrency, range]);

  useEffect(() => {
    if (legs.length) setFeedReceivedAt(new Date());
  }, [legs]);

  const series = useMemo<Series[]>(() => {
    const ordered = [...legs].sort((a, b) => (a.role === "BASE" ? 0 : 1) - (b.role === "BASE" ? 0 : 1));
    const prepared = ordered.map((leg) => ({ leg, raw: withLiveTail(leg.points ?? [], leg.price) }));
    // Never manufacture a horizontal history line for a reference/one-sample leg.
    const chartable = prepared.filter((entry) => entry.leg.source !== "FIXED" && entry.raw.length >= 2);
    const sampleCount = Math.min(420, Math.max(0, ...chartable.map((entry) => entry.raw.length)));
    if (sampleCount < 2) return [];

    return chartable.map(({ leg, raw }) => {
      const rawValues = resample(raw, sampleCount);
      const initial = rawValues[0];
      const values = rawValues.map((value) => ((value / initial) - 1) * 100);
      const isBase = leg.role === "BASE";
      const spread = Math.max(...values) - Math.min(...values);
      return {
        leg,
        values,
        rawValues,
        color: isBase ? "#ff5c8a" : "#f2c14e",
        colorClass: isBase ? "is-base" : "is-quote",
        flat: spread < 0.0001,
      };
    });
  }, [legs]);

  const sampleCount = series[0]?.values.length ?? 0;
  const maxZoom = sampleCount >= 2 ? Math.min(MAX_ZOOM, sampleCount / 2) : 1;
  const effectiveZoom = clamp(zoom, MIN_ZOOM, maxZoom);
  const visibleCount = sampleCount > 0 ? Math.max(2, Math.min(sampleCount, Math.ceil(sampleCount / effectiveZoom))) : 0;
  const maxPan = Math.max(0, sampleCount - visibleCount);
  const safePan = Math.round(clamp(pan, 0, maxPan));
  const endIndex = Math.max(0, sampleCount - 1 - safePan);
  const startIndex = Math.max(0, endIndex - visibleCount + 1);
  const currentIndex = hoverIndex == null ? endIndex : Math.round(clamp(hoverIndex, startIndex, endIndex));
  const actualZoom = visibleCount > 0 ? sampleCount / visibleCount : 1;

  const visibleValues = series.flatMap((entry) => entry.values.slice(startIndex, endIndex + 1));
  const rawMin = visibleValues.length ? Math.min(...visibleValues) : -1;
  const rawMax = visibleValues.length ? Math.max(...visibleValues) : 1;
  const spread = rawMax - rawMin || Math.max(Math.abs(rawMax) * 0.04, 0.2);
  const minY = rawMin - spread * 0.12;
  const maxY = rawMax + spread * 0.12;
  const plotWidth = WIDTH - PAD.left - PAD.right;
  const xFor = (index: number) => PAD.left + ((index - startIndex) / Math.max(1, endIndex - startIndex)) * plotWidth;
  const yFor = (value: number) => HEIGHT - PAD.bottom - ((value - minY) / (maxY - minY || 1)) * (HEIGHT - PAD.top - PAD.bottom);

  const pathFor = (values: number[]) => {
    let path = "";
    for (let index = startIndex; index <= endIndex; index += 1) {
      const value = values[index];
      if (!Number.isFinite(value)) continue;
      path += `${path ? "L" : "M"}${xFor(index).toFixed(2)} ${yFor(value).toFixed(2)} `;
    }
    return path.trim();
  };

  const zoomTo = (nextZoom: number, anchorRatio = 0.5) => {
    if (sampleCount < 2) return;
    const boundedZoom = clamp(nextZoom, MIN_ZOOM, maxZoom);
    const anchorIndex = startIndex + clamp(anchorRatio, 0, 1) * Math.max(1, visibleCount - 1);
    const nextVisible = Math.max(2, Math.min(sampleCount, Math.ceil(sampleCount / boundedZoom)));
    const nextMaxPan = Math.max(0, sampleCount - nextVisible);
    const nextStart = clamp(Math.round(anchorIndex - anchorRatio * (nextVisible - 1)), 0, nextMaxPan);
    setZoom(boundedZoom);
    setPan(nextMaxPan - nextStart);
  };
  const zoomIn = (anchorRatio = 0.5) => zoomTo(effectiveZoom * 1.5, anchorRatio);
  const zoomOut = (anchorRatio = 0.5) => zoomTo(effectiveZoom / 1.5, anchorRatio);
  const resetView = () => { setZoom(1); setPan(0); setHoverIndex(null); };

  const pointerRatio = (clientX: number, rect: DOMRect) => {
    const viewX = ((clientX - rect.left) / Math.max(1, rect.width)) * WIDTH;
    return clamp((viewX - PAD.left) / plotWidth, 0, 1);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (dragRef.current && dragRef.current.pointerId === event.pointerId) {
      const delta = (-(event.clientX - dragRef.current.startX) / Math.max(1, rect.width)) * visibleCount * (WIDTH / plotWidth);
      setPan(Math.round(clamp(dragRef.current.startPan + delta, 0, maxPan)));
      return;
    }
    const ratio = pointerRatio(event.clientX, rect);
    setHoverIndex(Math.round(startIndex + ratio * Math.max(0, endIndex - startIndex)));
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (sampleCount < 2) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = pointerRatio(event.clientX, rect);
    if (event.deltaY < 0) zoomIn(ratio); else zoomOut(ratio);
  };

  if (loading && !legs.length) return <div className="pair-overlay-empty" role="status">Loading live {pair} comparison data…</div>;
  if (!legs.length) return <div className="pair-overlay-empty" role="status">Live comparison data for {pair} is not available yet.</div>;
  if (!series.length || sampleCount < 2) return <div className="pair-overlay-empty" role="status">The providers have supplied live prices for {pair}, but not enough historical samples to draw a real comparison. No placeholder price line is generated.</div>;

  const activeLegRows = legs.map((leg) => {
    const entry = series.find((item) => item.leg.role === leg.role && item.leg.asset === leg.asset);
    const raw = entry?.rawValues[currentIndex] ?? leg.price;
    const converted = convert(raw, leg.unit);
    const relative = entry?.values[currentIndex];
    return { leg, entry, value: converted.value, unit: converted.unit || selectedCurrency, relative };
  });
  const hoverX = xFor(currentIndex);
  const ticks = [0, 1, 2, 3, 4].map((tick) => minY + ((maxY - minY) * tick) / 4);
  const missingLegs = activeLegRows.filter((row) => !row.entry);
  const flatSeries = series.filter((entry) => entry.flat);
  const rangeLabel = range === "24h" ? "24H" : range === "7d" ? "7D" : range === "30d" ? "30D" : range?.toUpperCase() ?? "SELECTED RANGE";

  return <section className="pair-overlay-card" aria-label={`${pair} live pair comparison chart`}>
    <div className="pair-overlay-heading">
      <div>
        <span className="pair-overlay-eyebrow">LIVE PAIR COMPARISON · {rangeLabel} · {sampleCount} SAMPLES</span>
        <h3>{pair} · both legs on one chart</h3>
        <p>Pink is the base asset; yellow is the quote asset. The vertical scale shows each asset’s percentage move from the first sample.</p>
        <small className="pair-overlay-feed-status"><i/> Feed response received {timeLabel(feedReceivedAt)} · latest price is appended to each provider history when it changes.</small>
      </div>
      <div className="pair-overlay-controls" aria-label="Chart zoom controls">
        <button type="button" onClick={() => zoomOut()} disabled={actualZoom <= 1.01} aria-label="Zoom out" title="Zoom out"><Minus size={14}/></button>
        <span>{actualZoom.toFixed(1).replace(/\.0$/, "")}×</span>
        <button type="button" onClick={() => zoomIn()} disabled={actualZoom >= maxZoom - 0.01} aria-label="Zoom in" title="Zoom in"><Plus size={14}/></button>
        <button type="button" onClick={resetView} disabled={actualZoom <= 1.01 && pan === 0} aria-label="Reset chart zoom" title="Reset view"><RotateCcw size={13}/></button>
      </div>
    </div>

    <div className="pair-overlay-current-values">
      {activeLegRows.map(({ leg, entry, value, unit, relative }) => {
        const colorClass = leg.role === "BASE" ? "is-base" : "is-quote";
        return <div className={`pair-overlay-value ${colorClass}`} key={leg.role + leg.asset}>
          <span className="pair-overlay-dot"/>
          <span className="pair-overlay-value-label">{leg.asset} <small>{leg.role}</small></span>
          <strong>{priceLabel(value, unit)}</strong>
          {entry ? <em>{signedPercent(relative ?? 0)}</em> : <em className="is-unavailable">NO HISTORY</em>}
        </div>;
      })}
    </div>

    <div className="pair-overlay-readout" aria-live="polite">
      <span>{hoverIndex == null ? `LATEST · SAMPLE ${currentIndex + 1}/${sampleCount}` : `TRACKING · SAMPLE ${currentIndex + 1}/${sampleCount}`}</span>
      {activeLegRows.map(({ leg, entry, value, unit, relative }) => (
        <span className={leg.role === "BASE" ? "is-base" : "is-quote"} key={leg.role + leg.asset}>
          <b>{leg.asset}</b> {priceLabel(value, unit)} {entry ? <strong>{signedPercent(relative ?? 0)}</strong> : <strong>history unavailable</strong>}
        </span>
      ))}
    </div>

    <div className="pair-overlay-plot-wrap" onWheel={onWheel}>
      <svg
        className="pair-overlay-plot"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${pair} relative performance chart. Hover to track both converted prices and relative percentage movement. Wheel or plus and minus to zoom around the pointer, drag to pan.`}
        onPointerMove={onPointerMove}
        onPointerLeave={() => { if (!dragRef.current) setHoverIndex(null); }}
        onPointerDown={(event) => {
          if (actualZoom <= 1.01) return;
          dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startPan: safePan };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={() => { dragRef.current = null; }}
      >
        <title>{pair} live relative performance · {rangeLabel}</title>
        {ticks.map((tick, index) => {
          const y = yFor(tick);
          return <g key={index}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} className="pair-overlay-grid-line"/>
            <text x={PAD.left - 12} y={y + 4} textAnchor="end" className="pair-overlay-axis-label">{signedPercent(tick)}</text>
          </g>;
        })}
        {series.map((entry) => {
          const path = pathFor(entry.values);
          const pointIndex = hoverIndex == null ? endIndex : currentIndex;
          return <g key={entry.leg.role + entry.leg.asset}>
            <path d={path} className={`pair-overlay-line ${entry.colorClass}`} style={{ stroke: entry.color }}/>
            <circle cx={xFor(pointIndex)} cy={yFor(entry.values[pointIndex] ?? 0)} r={hoverIndex == null ? 4 : 5} className={`pair-overlay-point ${entry.colorClass}`} style={{ fill: entry.color }}/>
          </g>;
        })}
        {hoverIndex != null && <line x1={hoverX} x2={hoverX} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="pair-overlay-crosshair"/>}
        <text x={PAD.left} y={HEIGHT - 12} className="pair-overlay-axis-label">Sample {startIndex + 1}</text>
        <text x={(PAD.left + WIDTH - PAD.right) / 2} y={HEIGHT - 12} textAnchor="middle" className="pair-overlay-axis-label">{rangeLabel} · sample order</text>
        <text x={WIDTH - PAD.right} y={HEIGHT - 12} textAnchor="end" className="pair-overlay-axis-label">Sample {endIndex + 1}</text>
      </svg>
    </div>

    <div className="pair-overlay-legend">
      {series.map((entry) => <span className={entry.colorClass} key={entry.leg.role + entry.leg.asset}><i/> {entry.leg.asset} · {entry.leg.role === "BASE" ? "Base" : "Quote"}</span>)}
      <small>Hover to track both prices · wheel / ± to zoom · drag to pan · reset to fit</small>
    </div>
    {missingLegs.length > 0 && <p className="pair-overlay-note">No historical line is drawn for {missingLegs.map((row) => row.leg.asset).join(" and ")}: the provider marks this leg as a reference asset or supplied fewer than two real samples. Its latest price remains visible above; no flat placeholder line is fabricated.</p>}
    {flatSeries.length > 0 && <p className="pair-overlay-note">{flatSeries.map((entry) => entry.leg.asset).join(" and ")} has unchanged values in the returned history for this range. The chart is showing the provider values as received, not inventing movement.</p>}
    <p className="pair-overlay-note">The provider breakdown currently supplies price arrays without candle timestamps, so the shared x-axis tracks sample order. “Feed response received” is the local time this browser received the latest response, not an exchange timestamp.</p>
  </section>;
}

/** Interactive original single-leg chart. It is additive: the individual BASE and QUOTE charts remain in place beside the combined overlay. */
type PairLegHistoryProps = {
  asset: string;
  role: "BASE" | "QUOTE";
  points: number[];
  livePrice: number | null;
  unit: string;
  selectedCurrency: string;
  range?: string;
  convert: (value: number | string | null | undefined, currency: string) => ConvertedAmount;
};

export function PairLegHistoryChart({ asset, role, points, livePrice, unit, selectedCurrency, range, convert }: PairLegHistoryProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(0);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [feedReceivedAt, setFeedReceivedAt] = useState<Date | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startPan: number } | null>(null);
  const color = role === "BASE" ? "#ff5c8a" : "#f2c14e";
  const colorClass = role === "BASE" ? "is-base" : "is-quote";

  const values = useMemo(() => withLiveTail(points, livePrice), [points, livePrice]);
  useEffect(() => { if (values.length) setFeedReceivedAt(new Date()); }, [values]);
  useEffect(() => { setZoom(1); setPan(0); setHoverIndex(null); }, [asset, range, selectedCurrency]);

  const count = values.length;
  const maxZoom = count >= 2 ? Math.min(MAX_ZOOM, count / 2) : 1;
  const effectiveZoom = clamp(zoom, 1, maxZoom);
  const visibleCount = count >= 2 ? Math.max(2, Math.min(count, Math.ceil(count / effectiveZoom))) : count;
  const maxPan = Math.max(0, count - visibleCount);
  const safePan = Math.round(clamp(pan, 0, maxPan));
  const endIndex = Math.max(0, count - 1 - safePan);
  const startIndex = Math.max(0, endIndex - visibleCount + 1);
  const currentIndex = hoverIndex == null ? endIndex : Math.round(clamp(hoverIndex, startIndex, endIndex));
  const actualZoom = visibleCount ? count / visibleCount : 1;
  const visible = values.slice(startIndex, endIndex + 1);
  const low = visible.length ? Math.min(...visible) : 0;
  const high = visible.length ? Math.max(...visible) : 1;
  const hasPriceMovement = high - low > Math.max(Math.abs(high) * 1e-10, 1e-12);
  const spread = high - low || Math.max(Math.abs(high) * 0.001, 0.000001);
  const W = 720, H = 190, P = { left: 12, right: 12, top: 14, bottom: 30 };
  const plotW = W - P.left - P.right;
  const xFor = (index: number) => P.left + ((index - startIndex) / Math.max(1, endIndex - startIndex)) * plotW;
  const yFor = (value: number) => hasPriceMovement ? H - P.bottom - ((value - low + spread * 0.08) / (spread * 1.16)) * (H - P.top - P.bottom) : (P.top + H - P.bottom) / 2;
  const path = visible.map((value, index) => `${index ? "L" : "M"}${xFor(startIndex + index).toFixed(2)} ${yFor(value).toFixed(2)}`).join(" ");

  const zoomTo = (next: number, anchorRatio = 0.5) => {
    const bounded = clamp(next, 1, maxZoom);
    const anchorIndex = startIndex + clamp(anchorRatio, 0, 1) * Math.max(1, visibleCount - 1);
    const nextVisible = Math.max(2, Math.min(count, Math.ceil(count / bounded)));
    const nextMaxPan = Math.max(0, count - nextVisible);
    const nextStart = clamp(Math.round(anchorIndex - anchorRatio * (nextVisible - 1)), 0, nextMaxPan);
    setZoom(bounded);
    setPan(nextMaxPan - nextStart);
  };
  const pointerRatio = (clientX: number, rect: DOMRect) => clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (count < 2) return;
    event.preventDefault();
    const ratio = pointerRatio(event.clientX, event.currentTarget.getBoundingClientRect());
    zoomTo(event.deltaY < 0 ? effectiveZoom * 1.5 : effectiveZoom / 1.5, ratio);
  };
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (dragRef.current?.pointerId === event.pointerId) {
      const delta = (-(event.clientX - dragRef.current.startX) / Math.max(1, rect.width)) * visibleCount;
      setPan(Math.round(clamp(dragRef.current.startPan + delta, 0, maxPan)));
      return;
    }
    const ratio = pointerRatio(event.clientX, rect);
    setHoverIndex(Math.round(startIndex + ratio * Math.max(0, endIndex - startIndex)));
  };

  if (count < 2) return <div className="pair-leg-interactive-empty">No historical samples for {asset}; latest price is shown above.</div>;

  const display = convert(values[currentIndex], unit);
  const relative = values[0] ? ((values[currentIndex] / values[0]) - 1) * 100 : 0;
  const rangeLabel = range === "24h" ? "24H" : range === "7d" ? "7D" : range === "30d" ? "30D" : range?.toUpperCase() ?? "SELECTED RANGE";
  const hoverX = xFor(currentIndex);

  return <div className={`pair-leg-interactive ${colorClass}`}>
    <div className="pair-leg-interactive-head">
      <span><b>{hoverIndex == null ? "LATEST PRICE" : `SAMPLE ${currentIndex + 1}/${count}`}</b><strong>{priceLabel(display.value, display.unit || selectedCurrency)}</strong></span>
      <span className={relative >= 0 ? "is-up" : "is-down"}>{signedPercent(relative)}</span>
      <div className="pair-leg-zoom" aria-label={`${asset} chart zoom controls`}>
        <button type="button" onClick={() => zoomTo(effectiveZoom / 1.5)} disabled={actualZoom <= 1.01} aria-label={`Zoom out ${asset}`} title="Zoom out"><Minus size={12}/></button>
        <small>{actualZoom.toFixed(1)}×</small>
        <button type="button" onClick={() => zoomTo(effectiveZoom * 1.5)} disabled={actualZoom >= maxZoom - 0.01} aria-label={`Zoom in ${asset}`} title="Zoom in"><Plus size={12}/></button>
        <button type="button" onClick={() => { setZoom(1); setPan(0); setHoverIndex(null); }} disabled={actualZoom <= 1.01 && pan === 0} aria-label={`Reset ${asset} chart`} title="Reset"><RotateCcw size={11}/></button>
      </div>
    </div>
    <div className="pair-leg-plot-wrap" onWheel={onWheel}>
      <svg className="pair-leg-plot" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${asset} ${role.toLowerCase()} asset historical prices. Hover for price tracking, use wheel or buttons to zoom, drag to pan.`}
        onPointerMove={onMove}
        onPointerLeave={() => { if (!dragRef.current) setHoverIndex(null); }}
        onPointerDown={(event) => { if (actualZoom <= 1.01) return; dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startPan: safePan }; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerUp={(event) => { if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
        onPointerCancel={() => { dragRef.current = null; }}>
        <title>{asset} {rangeLabel} live price chart</title>
        {[0, 1, 2, 3].map((tick) => {
          const v = low + ((high - low) * tick) / 3;
          const y = yFor(v);
          return <g key={tick}><line x1={P.left} x2={W - P.right} y1={y} y2={y} className="pair-leg-grid"/><text x={P.left + 4} y={y - 4} className="pair-leg-axis">{formatNumber(v)}</text></g>;
        })}
        <path d={path} className="pair-leg-line" style={{ stroke: color }}/>
        <circle cx={hoverIndex == null ? xFor(endIndex) : hoverX} cy={yFor(values[currentIndex])} r="4" className="pair-leg-marker" style={{ fill: color }}/>
        {hoverIndex != null && <line x1={hoverX} x2={hoverX} y1={P.top} y2={H - P.bottom} className="pair-leg-crosshair"/>}
        <text x={P.left} y={H - 8} className="pair-leg-axis">Sample {startIndex + 1}</text>
        <text x={W - P.right} y={H - 8} textAnchor="end" className="pair-leg-axis">Sample {endIndex + 1}</text>
      </svg>
    </div>
    <div className="pair-leg-foot"><small>Feed received {timeLabel(feedReceivedAt)} · {rangeLabel}</small><small>Hover to track · wheel / ± to zoom · drag to pan</small></div>
    {!hasPriceMovement && <small className="pair-leg-flat-note">The provider samples for this range are unchanged; the chart shows the received prices without inventing movement.</small>}
  </div>;
}
