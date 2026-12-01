"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/services/api-client";
import { buildFxGraph, graphRate, normalizeCurrency, serverRate, type FxRates, type TickerItem } from "./fx";

type Envelope<T> = { success: boolean; data: T };

/** Live ticker + live FX rates + a convert() helper for the currency picked in the top bar. */
export function useLiveMarkets(selectedCurrency: string, enabled = true) {
  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [fxRates, setFxRates] = useState<FxRates | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [loaded, setLoaded] = useState(false);
  const busy = useRef(false);

  const loadTicker = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const res = await apiRequest<Envelope<{ items: TickerItem[] }>>(`/user/market-data/ticker?currency=${encodeURIComponent(selectedCurrency)}`);
      setTicker(res.data?.items ?? []); setUpdatedAt(new Date());
    } catch { /* keep last prices */ } finally { busy.current = false; setLoaded(true); }
  }, [selectedCurrency]);
  const loadFx = useCallback(async () => {
    try {
      const res = await apiRequest<Envelope<FxRates>>("/user/market-data/fx-rates");
      if (res.data?.rates) setFxRates(res.data);
    } catch { /* keep last rates */ }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void loadTicker(); void loadFx();
    const t1 = window.setInterval(() => { if (!document.hidden) void loadTicker(); }, 5_000);
    const t2 = window.setInterval(() => { void loadFx(); }, 60_000);
    return () => { window.clearInterval(t1); window.clearInterval(t2); };
  }, [enabled, loadTicker, loadFx]);

  const graph = useMemo(() => buildFxGraph(ticker), [ticker]);
  const convert = useCallback((value: number | string | null | undefined, sourceCurrency: string) => {
    const n = value == null ? null : Number(value);
    const source = normalizeCurrency(sourceCurrency);
    if (n == null || !Number.isFinite(n)) return { value: null as number | null, unit: selectedCurrency, ok: true };
    const rate = graphRate(graph, source, selectedCurrency) ?? serverRate(fxRates, source, selectedCurrency);
    if (rate == null) return { value: n, unit: `${source} · FX unavailable`, ok: false };
    return { value: n * rate, unit: selectedCurrency, ok: true };
  }, [graph, fxRates, selectedCurrency]);

  return { ticker, fxRates, updatedAt, loaded, convert, reload: loadTicker };
}
