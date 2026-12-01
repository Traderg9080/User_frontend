"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { TickerItem } from "@/lib/fx";
import "./live-news.css";
import "./live-calendar.css";
import "./market-intel.css";
import "./analysis-tools.css";
import "./analysis-premium-v14.css";

/** State that survives page reloads (browser only, never sent to a server). */
export function useStored<T>(key: string, initial: T): [T, (value: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = window.localStorage.getItem(key); if (raw) setValue({ ...(initial as object), ...JSON.parse(raw) } as T); } catch { /* storage unavailable */ }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { if (!ready) return; try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } }, [key, value, ready]);
  return [value, setValue];
}

export const num = (v: string | number | undefined | null): number => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) ? n : NaN; };
export const ok = (n: number) => Number.isFinite(n);
export function fmt(n: number | null | undefined, max = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 2 : abs >= 10 ? Math.min(max, 2) : Math.max(max, 4);
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(n);
}
export const money = (n: number, unit = "") => (Number.isFinite(n) ? `${n < 0 ? "-" : ""}${unit}${fmt(Math.abs(n), 2)}` : "—");

export function Field({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return <label className="tool-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function NumField({ label, value, onChange, hint, suffix, step = "any", min }: { label: string; value: string; onChange: (v: string) => void; hint?: string; suffix?: string; step?: string; min?: number }) {
  return <Field label={label} hint={hint}><span className="tool-input"><input inputMode="decimal" type="number" step={step} min={min} value={value} onChange={(e) => onChange(e.target.value)}/>{suffix && <em>{suffix}</em>}</span></Field>;
}
export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" | "warn" }) {
  return <div className={`tool-stat ${tone ? `is-${tone}` : ""}`}><span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</div>;
}
export function Flag({ tone, children }: { tone: "good" | "warn" | "bad" | "info"; children?: ReactNode }) {
  return <div className={`tool-flag is-${tone}`}><i/><span>{children}</span></div>;
}
export function Tabs<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return <div className="finance-chart-periods tool-tabs" role="tablist">{items.map((i) => <button key={i.id} type="button" role="tab" aria-selected={value === i.id} className={value === i.id ? "is-active" : ""} onClick={() => onChange(i.id)}>{i.label}</button>)}</div>;
}

export function InstrumentSelect({ items, value, onChange, label = "Instrument" }: { items: TickerItem[]; value: string; onChange: (id: string) => void; label?: string }) {
  return <Field label={label}><select className="tool-select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
    <option value="">{items.length ? "Select instrument…" : "Loading live instruments…"}</option>
    {items.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.symbol})</option>)}
  </select></Field>;
}
