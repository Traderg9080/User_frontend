"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, RefreshCw, Sparkles } from "lucide-react";
import { getEconomicCalendar, type CalendarData, type CalendarEvent, type CalendarImpact } from "@/services/market-calendar";
import "./live-calendar.css";

type Props = { onAsk: (prompt: string) => void; onNavigate: (page: string) => void };
const ranges = [{ label: "Today", value: "today" }, { label: "Tomorrow", value: "tomorrow" }, { label: "This week", value: "week" }, { label: "Next 7 days", value: "next7" }] as const;
type RangeKey = typeof ranges[number]["value"];
const impacts: { label: string; value: "" | CalendarImpact }[] = [{ label: "All impact", value: "" }, { label: "High", value: "HIGH" }, { label: "Medium", value: "MEDIUM" }, { label: "Low", value: "LOW" }];

function windowFor(range: RangeKey): { from: Date; to: Date } {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  if (range === "today") return { from: start, to: new Date(start.getTime() + day - 1) };
  if (range === "tomorrow") return { from: new Date(start.getTime() + day), to: new Date(start.getTime() + 2 * day - 1) };
  if (range === "week") { const mondayShift = (start.getDay() + 6) % 7; const monday = new Date(start.getTime() - mondayShift * day); return { from: monday, to: new Date(monday.getTime() + 7 * day - 1) }; }
  return { from: start, to: new Date(start.getTime() + 7 * day - 1) };
}
const dayKey = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function countdown(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "now";
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d >= 1) return `in ${d}d ${h % 24}h`;
  if (h >= 1) return `in ${h}h ${m % 60}m`;
  return `in ${m}m`;
}
const num = (v: string) => { const n = parseFloat(v.replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : null; };
function outcome(e: CalendarEvent): "better" | "worse" | null {
  const a = num(e.actual), f = num(e.forecast);
  if (a == null || f == null || a === f) return null;
  return a > f ? "better" : "worse"; // higher than forecast; whether that is good depends on the indicator, so only direction is colored
}

/** Economic calendar: live events by day, impact + currency filters, countdown to the next high-impact release. */
export function LiveCalendar({ onAsk, onNavigate }: Props) {
  const [range, setRange] = useState<RangeKey>("today");
  const [impact, setImpact] = useState<"" | CalendarImpact>("");
  const [currency, setCurrency] = useState("");
  const [data, setData] = useState<CalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [, setTick] = useState(0);
  const busy = useRef(false);

  const load = useCallback(async (silent: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (silent) setRefreshing(true); else setLoading(true);
    try {
      const w = windowFor(range);
      setData(await getEconomicCalendar({ ...w, impact: impact || undefined, currency: currency || undefined }));
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load the economic calendar."); }
    finally { busy.current = false; setLoading(false); setRefreshing(false); }
  }, [range, impact, currency]);

  useEffect(() => { void load(false); }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => { if (!document.hidden) void load(true); }, 60_000);
    const clock = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => { window.clearInterval(t); window.clearInterval(clock); };
  }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of data?.events ?? []) { const k = dayKey(e.eventAt); (map.get(k) ?? map.set(k, []).get(k)!).push(e); }
    return [...map.entries()];
  }, [data]);
  const nextEvent = data?.events.find((e) => e.status === "UPCOMING") ?? null;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const ask = (e: CalendarEvent) => onAsk(`Explain this economic event for a trader (research only, not financial advice): what it measures, why it matters for ${e.currency}, how markets usually react to a result above or below forecast, and which pairs to watch.\n\nEvent: ${e.title} (${e.currency}, ${e.impact.toLowerCase()} impact)\nTime: ${new Date(e.eventAt).toLocaleString()}\nForecast: ${e.forecast || "n/a"} · Previous: ${e.previous || "n/a"}${e.actual ? ` · Actual: ${e.actual}` : ""}`);
  const askWeek = () => onAsk(`Give me a trading-week briefing from this economic calendar: the key events, the currencies most affected and what to prepare for (research only).\n\n${(data?.events ?? []).filter((e) => e.impact === "HIGH").slice(0, 12).map((e) => `${new Date(e.eventAt).toLocaleString()} · ${e.currency} · ${e.title} (forecast ${e.forecast || "n/a"}, previous ${e.previous || "n/a"})`).join("\n")}`);

  return <div className="cal-live" aria-label="Economic calendar">
    <div className="news-head">
      <div>
        <div className="finance-eyebrow"><span className="finance-eyebrow-mark"/>TRADER WORLD / MARKET INTELLIGENCE</div>
        <h1>Economic <span className="finance-heading-muted">Calendar</span></h1>
        <p>Scheduled releases that move currencies, with forecast, previous and actual values in your local time ({tz}).</p>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span className="finance-ticker-live"><i/> {data ? `Live · ${new Date(data.generatedAt).toLocaleTimeString()}` : "Connecting…"}</span>
        <button type="button" className="finance-outline-button" onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "spin" : ""}/> Refresh</button>
        <button type="button" className="finance-outline-button" onClick={askWeek} disabled={!data?.events.length}><Sparkles size={14}/> AI briefing</button>
      </div>
    </div>

    <div className="news-toolbar">
      <div className="finance-chart-periods" role="tablist" aria-label="Date range">
        {ranges.map((r) => <button key={r.value} type="button" role="tab" aria-selected={range === r.value} className={range === r.value ? "is-active" : ""} onClick={() => setRange(r.value)}>{r.label}</button>)}
      </div>
      <div className="cal-filters">
        <div className="finance-chart-periods" role="group" aria-label="Impact filter">
          {impacts.map((i) => <button key={i.label} type="button" className={impact === i.value ? "is-active" : ""} onClick={() => setImpact(i.value)}>{i.label}</button>)}
        </div>
        <select className="cal-select" aria-label="Currency filter" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="">All currencies</option>
          {(data?.currencies ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
    </div>

    <div className="news-layout">
      <section className="finance-panel">
        <div className="finance-panel-header"><div><span className="finance-kicker">SCHEDULE</span><h2>Upcoming &amp; recent releases</h2></div><span className="finance-section-meta">{data ? `${data.total} events` : ""}</span></div>
        {error && <div className="news-error" role="alert">{error} <button type="button" className="finance-text-link" onClick={() => void load(false)}>Retry</button></div>}
        {loading && !data && <>{[0, 1, 2, 3, 4].map((n) => <div key={n} className="news-skeleton" style={{ height: 52 }}/>)}</>}
        {!loading && !error && !groups.length && <div className="news-empty"><CalendarClock size={22}/><p>No events match these filters for this period.{data?.source.origin === "NONE" ? " The calendar sources have not returned data yet." : ""}</p></div>}
        {groups.map(([day, list]) => <div className="cal-day" key={day}>
          <div className="cal-day-head">{day}<small>{list.length} events</small></div>
          <div className="cal-table" role="table">
            <div className="cal-row cal-row-head" role="row"><span>Time</span><span>Cur.</span><span>Impact</span><span>Event</span><span>Actual</span><span>Forecast</span><span>Previous</span><span/></div>
            {list.map((e) => {
              const o = outcome(e);
              return <div className={`cal-row ${e.status === "RELEASED" ? "is-released" : ""} ${e.id === nextEvent?.id ? "is-next" : ""}`} role="row" key={e.id}>
                <span className="cal-time">{timeLabel(e.eventAt)}</span>
                <span className="cal-cur">{e.currency}</span>
                <span className={`cal-impact is-${e.impact.toLowerCase()}`} title={`${e.impact.toLowerCase()} impact`}><i/><i/><i/></span>
                <span className="cal-title">{e.title}{e.period ? <small> · {e.period}</small> : null}{e.id === nextEvent?.id && <em className="cal-next-pill">Next · {countdown(e.eventAt)}</em>}</span>
                <span className={`cal-val cal-actual ${o ? `is-${o}` : ""}`}>{e.actual || (e.status === "AWAITING" ? "Awaiting" : "—")}</span>
                <span className="cal-val">{e.forecast || "—"}</span>
                <span className="cal-val">{e.previous || "—"}</span>
                <button type="button" className="cal-ai" aria-label={`Ask AI about ${e.title}`} onClick={() => ask(e)}><Sparkles size={13}/></button>
              </div>;
            })}
          </div>
        </div>)}
      </section>

      <aside className="news-side">
        <section className="finance-panel">
          <div className="finance-panel-header" style={{ marginBottom: 4 }}><div><span className="finance-kicker">NEXT HIGH IMPACT</span><h2>{data?.nextHighImpact ? countdown(data.nextHighImpact.eventAt) : "None scheduled"}</h2></div></div>
          {data?.nextHighImpact ? <>
            <p className="finance-side-helper"><b>{data.nextHighImpact.currency}</b> · {data.nextHighImpact.title}<br/>{new Date(data.nextHighImpact.eventAt).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" })}</p>
            <button type="button" className="finance-side-action" onClick={() => ask(data.nextHighImpact!)}>Ask AI about it <Sparkles size={14}/></button>
          </> : <p className="finance-side-helper">No upcoming high-impact event in the loaded period.</p>}
        </section>
        <section className="finance-panel">
          <div className="finance-panel-header" style={{ marginBottom: 6 }}><div><span className="finance-kicker">THIS PERIOD</span><h2>Impact mix</h2></div></div>
          {([["High", data?.counts.high, "cal-impact is-high"], ["Medium", data?.counts.medium, "cal-impact is-medium"], ["Low", data?.counts.low, "cal-impact is-low"]] as const).map(([label, n, cls]) => <div className="news-source-row" key={label}><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span className={cls}><i/><i/><i/></span>{label}</span><b>{n ?? 0}</b></div>)}
          {!!data?.counts.holiday && <div className="news-source-row"><span>Holidays</span><b>{data.counts.holiday}</b></div>}
        </section>
        <section className="finance-panel">
          <div className="finance-panel-header" style={{ marginBottom: 6 }}><div><span className="finance-kicker">DATA STATUS</span><h2>Calendar source</h2></div></div>
          <p className="finance-side-helper">{data ? (data.source.origin === "PROVIDER" ? `Provider calendar · ${data.source.providerEvents} events${data.source.providerSyncedAt ? ` (synced ${new Date(data.source.providerSyncedAt).toLocaleTimeString()})` : ""}.` : data.source.origin === "LIVE_FEED" ? "Live public calendar feed (no provider data stored for this period). Actual values appear when your provider calendar is synced." : "No calendar data returned yet.") : "Connecting…"} Refreshes every minute.</p>
          <button className="finance-side-action" type="button" onClick={() => onNavigate("Trading News AI")}>Open live news <Sparkles size={14}/></button>
        </section>
      </aside>
    </div>
    <div className="finance-footer-info"><span>Event times, forecasts and results come from third-party data and can be revised. Research only, not financial advice.</span></div>
  </div>;
}
