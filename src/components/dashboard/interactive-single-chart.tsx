"use client";

/* TWAI_SINGLE_CHART_ZOOM_COMPONENT: reusable zoom, pan and hover tracking for single-instrument charts. */

import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { formatNumber } from "@/lib/fx";
import "./interactive-single-chart.css";

export type SingleChartSeries = {
  id: string;
  label: string;
  color: string;
  values: Array<number | null | undefined>;
  width?: number;
  dash?: boolean;
};
export type SingleChartReference = {
  id: string;
  label: string;
  value: number;
  color: string;
  dash?: boolean;
};
type Props = {
  series: SingleChartSeries[];
  timestamps?: Array<string | null | undefined>;
  references?: SingleChartReference[];
  unit?: string;
  height?: number;
  emptyMessage?: string;
  ariaLabel?: string;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const valid = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value);
const formatTimestamp = (value?: string | null) => {
  if (!value) return "";
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toLocaleString() : value;
};

/**
 * Interactive controls for the existing provider-backed single-instrument series.
 * The component only plots supplied samples: it does not generate or interpolate prices.
 */
export function InteractiveSingleChart({
  series,
  timestamps = [],
  references = [],
  unit = "",
  height = 300,
  emptyMessage = "Historical price history is not available for this instrument and range.",
  ariaLabel = "Interactive instrument price chart",
}: Props) {
  const total = series[0]?.values.length ?? 0;
  const alignedSeries = series.filter((item) => item.values.length === total);
  const minWindow = Math.min(total, 6);
  const [view, setView] = useState({ start: 0, count: total });
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const drag = useRef<{ pointerId: number; x: number; start: number } | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const latestTimestamp = timestamps.length === total ? timestamps[total - 1] ?? null : null;
  const previousData = useRef({ total, latestTimestamp });

  // When new samples arrive, keep a zoomed view pinned to the latest edge only if
  // the user was already following the latest sample. Historical pans stay in place.
  useEffect(() => {
    const previous = previousData.current;
    if (previous.total !== total) {
      setView((current) => {
        const oldCount = Math.max(0, Math.min(previous.total, current.count || previous.total));
        const oldStart = clamp(current.start, 0, Math.max(0, previous.total - oldCount));
        const wasAtLatest = oldCount > 0 && oldStart + oldCount >= previous.total;
        if (total <= 0) return { start: 0, count: 0 };
        if (previous.total === 0 || oldCount >= previous.total) return { start: 0, count: total };
        const nextCount = Math.max(minWindow, Math.min(total, oldCount));
        return {
          start: wasAtLatest ? Math.max(0, total - nextCount) : Math.min(oldStart, Math.max(0, total - nextCount)),
          count: nextCount,
        };
      });
      setHoverIndex(null);
    }
    previousData.current = { total, latestTimestamp };
  }, [total, latestTimestamp, minWindow]);

  const visibleCount = total ? clamp(view.count || total, minWindow || 1, total) : 0;
  const start = total ? clamp(view.start, 0, Math.max(0, total - visibleCount)) : 0;
  const end = Math.min(total, start + visibleCount);
  const actualZoom = total > 0 ? total / Math.max(1, visibleCount) : 1;
  const width = 900;
  const plotLeft = 66;
  const plotRight = 16;
  const plotTop = 14;
  const plotBottom = 28;
  const innerWidth = width - plotLeft - plotRight;
  const innerHeight = height - plotTop - plotBottom;

  const visibleValues = useMemo(() => {
    const values: number[] = [];
    for (const item of alignedSeries) {
      for (let index = start; index < end; index += 1) {
        const value = item.values[index];
        if (valid(value)) values.push(value);
      }
    }
    for (const reference of references) if (valid(reference.value)) values.push(reference.value);
    return values;
  }, [alignedSeries, references, start, end]);

  const hasUsableData = total >= 2 && alignedSeries.length > 0 && visibleValues.length > 1;
  const rawMin = hasUsableData ? Math.min(...visibleValues) : 0;
  const rawMax = hasUsableData ? Math.max(...visibleValues) : 1;
  const rawSpan = rawMax - rawMin;
  const fallbackSpan = Math.max(Math.abs(rawMax) * 0.002, 0.000001);
  const span = rawSpan || fallbackSpan;
  const min = rawMin - span * 0.08;
  const max = rawMax + span * 0.08;
  const xAt = (index: number) => plotLeft + ((index - start) / Math.max(1, visibleCount - 1)) * innerWidth;
  const yAt = (value: number) => plotTop + ((max - value) / (max - min || 1)) * innerHeight;
  const makePath = (values: Array<number | null | undefined>) => {
    let path = "";
    let penDown = false;
    for (let index = start; index < end; index += 1) {
      const value = values[index];
      if (!valid(value)) { penDown = false; continue; }
      path += `${penDown ? "L" : "M"}${xAt(index).toFixed(2)} ${yAt(value).toFixed(2)} `;
      penDown = true;
    }
    return path.trim();
  };

  const getAnchorRatio = (clientX: number) => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0.5;
    const svgX = ((clientX - rect.left) / rect.width) * width;
    return clamp((svgX - plotLeft) / innerWidth, 0, 1);
  };
  const zoom = (factor: number, ratio = 0.5) => {
    if (total <= minWindow) return;
    const oldCount = clamp(visibleCount, minWindow, total);
    const nextCount = clamp(Math.round(oldCount * factor), minWindow, total);
    const anchorIndex = start + ratio * Math.max(0, oldCount - 1);
    const nextStart = clamp(Math.round(anchorIndex - ratio * Math.max(0, nextCount - 1)), 0, total - nextCount);
    setView({ start: nextStart, count: nextCount });
    setHoverIndex(null);
  };
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (total <= minWindow) return;
    event.preventDefault();
    zoom(event.deltaY < 0 ? 0.78 : 1.28, getAnchorRatio(event.clientX));
  };
  const indexAt = (clientX: number) => clamp(start + Math.round(getAnchorRatio(clientX) * Math.max(0, visibleCount - 1)), start, Math.max(start, end - 1));
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (visibleCount >= total || event.button !== 0) return;
    drag.current = { pointerId: event.pointerId, x: event.clientX, start };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const activeDrag = drag.current;
    if (activeDrag?.pointerId === event.pointerId) {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width > 0) {
        const plotWidth = rect.width * (innerWidth / width);
        const shift = plotWidth > 0 ? Math.round(((event.clientX - activeDrag.x) / plotWidth) * visibleCount) : 0;
        setView((current) => ({ ...current, start: clamp(activeDrag.start - shift, 0, total - visibleCount) }));
      }
      return;
    }
    if (hasUsableData) setHoverIndex(indexAt(event.clientX));
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  const currentHover = hoverIndex != null && hoverIndex >= start && hoverIndex < end ? hoverIndex : null;
  const readoutIndex = currentHover ?? Math.max(0, end - 1);
  const readoutLabel = currentHover == null
    ? "Latest visible sample"
    : formatTimestamp(timestamps[readoutIndex] ?? null) || `Sample ${readoutIndex + 1}`;

  if (!hasUsableData) return <div className="twai-single-chart-empty" role="status">{emptyMessage}</div>;

  return (
    <div className="twai-single-chart">
      <div className="twai-single-chart-toolbar">
        <div className="twai-single-chart-legend" aria-label="Chart series">
          {alignedSeries.map((item) => <span key={item.id}><i style={{ background: item.color }}/>{item.label}</span>)}
          {references.map((item) => <span key={item.id}><i style={{ background: item.color, borderTop: item.dash ? "1px dashed currentColor" : undefined }}/>{item.label}</span>)}
        </div>
        <div className="twai-single-chart-controls" aria-label="Chart zoom controls">
          <button type="button" title="Zoom out" aria-label="Zoom out" disabled={visibleCount >= total} onClick={() => zoom(1.28)}><Minus size={14}/></button>
          <span className="twai-single-chart-zoom">{actualZoom.toFixed(1)}×</span>
          <button type="button" title="Zoom in" aria-label="Zoom in" disabled={visibleCount <= minWindow} onClick={() => zoom(0.78)}><Plus size={14}/></button>
          <button type="button" title="Reset zoom" aria-label="Reset zoom" disabled={visibleCount >= total && start === 0} onClick={() => { setView({ start: 0, count: total }); setHoverIndex(null); }}><RotateCcw size={13}/></button>
        </div>
      </div>

      <div className="twai-single-chart-readout" aria-live="polite">
        <span>{readoutLabel}</span>
        {alignedSeries.map((item) => {
          const value = item.values[readoutIndex];
          return <b key={item.id} style={{ color: item.color }}>{item.label}: {valid(value) ? `${formatNumber(value)} ${unit}` : "—"}</b>;
        })}
        {references.map((item) => <b key={item.id} style={{ color: item.color }}>{item.label}: {formatNumber(item.value)} {unit}</b>)}
      </div>

      <div
        ref={plotRef}
        className={`twai-single-chart-plot ${visibleCount < total ? "is-zoomed" : ""} ${drag.current ? "is-dragging" : ""}`}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => { if (!drag.current) setHoverIndex(null); }}
        role="group"
        aria-label={ariaLabel}
        style={{ height }}
      >
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={ariaLabel}>
          {Array.from({ length: 5 }, (_, row) => {
            const value = max - (row / 4) * (max - min);
            const y = plotTop + (row / 4) * innerHeight;
            return <g key={row}>
              <line x1={plotLeft} x2={width - plotRight} y1={y} y2={y} className="twai-chart-grid-line"/>
              <text x={plotLeft - 8} y={y + 3} textAnchor="end" className="twai-chart-axis-label">{formatNumber(value)}</text>
            </g>;
          })}
          {references.map((reference) => <line key={reference.id} x1={plotLeft} x2={width - plotRight} y1={yAt(reference.value)} y2={yAt(reference.value)} stroke={reference.color} strokeWidth="1.2" strokeDasharray={reference.dash ? "5 5" : undefined} opacity=".8" vectorEffect="non-scaling-stroke"/>)}
          {alignedSeries.map((item) => <path key={item.id} d={makePath(item.values)} fill="none" stroke={item.color} strokeWidth={item.width ?? 2.2} strokeDasharray={item.dash ? "5 5" : undefined} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}
          {currentHover != null && <g>
            <line x1={xAt(currentHover)} x2={xAt(currentHover)} y1={plotTop} y2={height - plotBottom} className="twai-chart-crosshair"/>
            {alignedSeries.map((item) => {
              const value = item.values[currentHover];
              return valid(value) ? <circle key={item.id} cx={xAt(currentHover)} cy={yAt(value)} r="4.2" fill={item.color} stroke="#070707" strokeWidth="1.5"/> : null;
            })}
          </g>}
        </svg>
        <div className="twai-single-chart-x-axis"><span>{formatTimestamp(timestamps[start] ?? null) || `Sample ${start + 1}`}</span><span>{visibleCount} visible / {total} samples</span><span>{formatTimestamp(timestamps[end - 1] ?? null) || `Sample ${end}`}</span></div>
      </div>

      <div className="twai-single-chart-footer">
        <span>{timestamps.length === total ? "Provider sample times shown where supplied" : "Provider sample order (timestamps not supplied)"}</span>
        <span>Hover to track · Scroll or +/− to zoom · Drag to pan · Reset to fit</span>
      </div>
    </div>
  );
}
