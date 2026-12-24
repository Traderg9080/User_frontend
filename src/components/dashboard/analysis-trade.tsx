"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Sparkles, Upload } from "lucide-react";
import { useLiveMarkets } from "@/lib/use-live-fx";
import { apiRequest } from "@/services/api-client";
import { getEconomicCalendar, type CalendarData } from "@/services/market-calendar";
import { getLiveNews, type LiveNewsData } from "@/services/market-news";
import { Empty, PairLegs, Panel, Shell, assetsOfItem, countdown, useLegs } from "./market-intel";
import { Flag, InstrumentSelect, NumField, Stat, Tabs, fmt, money, num, ok, useStored } from "./analysis-common";
import { InteractiveSingleChart } from "./interactive-single-chart"; // TWAI_V20_SINGLE_CHART_ZOOM
import { RISK_DEFAULTS } from "./analysis-calc";

type Props = { selectedCurrency: string; onAsk: (prompt: string) => void; onNavigate: (page: string) => void };

/* ================================= PRE-TRADE CHECKLIST ================================= */
type Status = "pass" | "warn" | "fail" | "na";
const MANUAL = [
  { id: "trend", title: "Higher-timeframe trend agrees with my direction", hint: "Check at least one timeframe above the one you trade." },
  { id: "setup", title: "My setup trigger has actually printed", hint: "Entry follows my written rules, not a prediction." },
  { id: "level", title: "Entry is at a meaningful level", hint: "Support, resistance, pivot or a clear structure point." },
  { id: "plan", title: "This trade is in my trading plan (not FOMO)", hint: "Would I take it if I had just missed a big move? If not, skip." },
  { id: "revenge", title: "I am not trying to win back a previous loss", hint: "Revenge trades are the fastest way to break a daily limit." },
  { id: "state", title: "I am rested, focused and not rushed", hint: "No big emotions, no distractions, no time pressure." },
  { id: "size", title: "Position size is calculated from my stop distance", hint: "Use the Calculators page, never a guess." },
  { id: "exit", title: "I know my exit plan before I enter", hint: "Where I take profit, trail or move the stop." }
] as const;
const CHECK_DEFAULTS = { dir: "long", entry: "", stop: "", target: "", tradeRisk: "1", lossToday: "0", inst: "", done: [] as string[] };

export function PreTradeChecklist({ selectedCurrency, onAsk, onNavigate }: Props) {
  const { ticker, updatedAt } = useLiveMarkets(selectedCurrency, true);
  const [c, setC] = useStored("twai.checklist.v1", CHECK_DEFAULTS);
  const [plan] = useStored("twai.riskplan.v1", RISK_DEFAULTS);
  const [cal, setCal] = useState<CalendarData | null>(null);
  const [news, setNews] = useState<LiveNewsData | null>(null);
  const [copied, setCopied] = useState(false);
  const set = (k: keyof typeof CHECK_DEFAULTS) => (v: string) => setC((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    let alive = true;
    const load = () => {
      const now = Date.now();
      void getEconomicCalendar({ from: new Date(now - 30 * 60_000), to: new Date(now + 6 * 3_600_000) }).then((d) => alive && setCal(d)).catch(() => undefined);
      void getLiveNews({ limit: 60 }).then((d) => alive && setNews(d)).catch(() => undefined);
    };
    load(); const t = window.setInterval(load, 120_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);

  const item = ticker.find((t) => t.id === c.inst) ?? null;
  const codes = item ? assetsOfItem(item) : [];
  const entry = num(c.entry), stop = num(c.stop), target = num(c.target), risk = num(c.tradeRisk), lossToday = num(c.lossToday);
  const long = c.dir === "long";
  const planRisk = num(plan.riskPct), planDaily = num(plan.dailyLossPct);

  const auto = useMemo(() => {
    const out: { id: string; title: string; status: Status; detail: string; critical?: boolean; weight: number }[] = [];
    out.push({ id: "live", title: "Live market data is fresh", weight: 1, status: !item ? "na" : item.freshness === "FRESH" ? "pass" : item.freshness === "STALE" ? "warn" : "fail", detail: !item ? "Select an instrument." : item.freshness === "FRESH" ? "Price feed is live." : "Price is delayed or missing; do not trade off stale prices." });
    const stopOk = ok(entry) && ok(stop) && (long ? stop < entry : stop > entry);
    out.push({ id: "stop", title: "Stop-loss is defined on the correct side", weight: 3, critical: true, status: !ok(entry) || !ok(stop) ? "na" : stopOk ? "pass" : "fail", detail: !ok(entry) || !ok(stop) ? "Enter entry and stop below." : stopOk ? "Stop sits on the protective side of entry." : `For a ${long ? "long" : "short"}, the stop must be ${long ? "below" : "above"} entry.` });
    const r = Math.abs(target - entry) / Math.abs(entry - stop), sane = ok(target) && (target > entry) === long;
    out.push({ id: "rr", title: "Reward-to-risk is at least 1 : 2", weight: 2, status: !ok(r) || !stopOk ? "na" : !sane ? "fail" : r >= 2 ? "pass" : r >= 1.5 ? "warn" : "fail", detail: !ok(r) || !stopOk ? "Enter entry, stop and target." : !sane ? "Target is on the wrong side of entry." : `Planned R:R is 1 : ${r.toFixed(2)}.` });
    out.push({ id: "risk", title: "Trade risk is within my plan", weight: 3, critical: true, status: !ok(risk) ? "na" : !ok(planRisk) ? "warn" : risk <= planRisk ? "pass" : "fail", detail: !ok(risk) ? "Enter this trade's risk %." : `This trade risks ${risk}% vs your plan limit of ${fmt(planRisk)}% (set in Risk Planner).` });
    const used = (ok(lossToday) ? lossToday : 0) + (ok(risk) ? risk : 0);
    out.push({ id: "daily", title: "Daily loss limit still has room", weight: 3, critical: true, status: !ok(planDaily) ? "na" : used <= planDaily ? "pass" : "fail", detail: !ok(planDaily) ? "Set a daily limit in Risk Planner." : `Lost today ${fmt(lossToday || 0)}% + this trade ${fmt(risk || 0)}% = ${fmt(used)}% of your ${fmt(planDaily)}% daily limit.` });
    const events = (cal?.events ?? []).filter((e) => e.impact === "HIGH" && e.status === "UPCOMING" && (codes.includes(e.currency) || (item?.market === "CRYPTO" && e.currency === "USD")));
    const soon = events[0], mins = soon ? (new Date(soon.eventAt).getTime() - Date.now()) / 60_000 : Infinity;
    out.push({ id: "event", title: "No high-impact news in the next 30 minutes", weight: 3, critical: true, status: !item ? "na" : mins < 30 ? "fail" : mins < 120 ? "warn" : "pass", detail: !item ? "Select an instrument." : soon ? `${soon.currency} ${soon.title} ${countdown(soon.eventAt)}.` : "No related high-impact release in the next 6 hours." });
    const heads = (news?.items ?? []).filter((n) => n.assets.some((a) => codes.includes(a))), avg = heads.length ? heads.reduce((a, h) => a + (h.sentiment ?? 0), 0) / heads.length : 0;
    const against = long ? avg <= -0.15 : avg >= 0.15;
    out.push({ id: "news", title: "Headline tone is not strongly against my direction", weight: 1, status: !item ? "na" : !heads.length ? "pass" : against ? "warn" : "pass", detail: !item ? "Select an instrument." : heads.length ? `${heads.length} recent headlines, average tone ${avg >= 0.15 ? "bullish" : avg <= -0.15 ? "bearish" : "neutral"}${against ? ", which leans against your trade" : ""}.` : "No recent headlines mention this instrument." });
    return out;
  }, [item, entry, stop, target, long, risk, planRisk, planDaily, lossToday, cal, news, codes]);

  const manualDone = new Set(c.done);
  const { score, verdict, blockers } = useMemo(() => {
    let got = 0, total = 0; const blockers: string[] = [];
    for (const a of auto) { if (a.status === "na") continue; total += a.weight; got += a.status === "pass" ? a.weight : a.status === "warn" ? a.weight * 0.5 : 0; if (a.critical && a.status === "fail") blockers.push(a.title); }
    for (const m of MANUAL) { total += 1; if (manualDone.has(m.id)) got += 1; }
    const s = total ? Math.round((got / total) * 100) : 0;
    return { score: s, blockers, verdict: blockers.length ? { label: "Do not trade yet", tone: "bad" as const } : s >= 85 ? { label: "Ready to trade", tone: "good" as const } : s >= 65 ? { label: "Proceed with caution", tone: "warn" as const } : { label: "Wait for a better setup", tone: "bad" as const } };
  }, [auto, manualDone]);

  const toggle = (id: string) => setC((p) => ({ ...p, done: p.done.includes(id) ? p.done.filter((x) => x !== id) : [...p.done, id] }));
  const summary = `Pre-trade checklist - ${item ? item.symbol : "no instrument"} ${long ? "LONG" : "SHORT"}\nScore ${score}% - ${verdict.label}\n` + auto.map((a) => `[${a.status.toUpperCase()}] ${a.title}: ${a.detail}`).join("\n") + "\n" + MANUAL.map((m) => `[${manualDone.has(m.id) ? "X" : " "}] ${m.title}`).join("\n");
  const copy = async () => { try { await navigator.clipboard.writeText(summary); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ } };
  const ringColor = verdict.tone === "good" ? "#42ad98" : verdict.tone === "warn" ? "#e0a145" : "#d47c80";
  const circ = 2 * Math.PI * 40;

  return <Shell title="Pre-Trade" accent="Checklist" subtitle="Run every trade through the same rules. Market checks use live prices, news and the economic calendar; the rest are your own discipline checks." live={updatedAt}
    actions={<><button type="button" className="finance-outline-button" onClick={() => void copy()}><Copy size={14}/> {copied ? "Copied" : "Copy"}</button><button type="button" className="finance-outline-button" onClick={() => onAsk(`Review my pre-trade checklist honestly and point out anything I am overlooking (research only, not financial advice).\n\n${summary}`)}><Sparkles size={14}/> AI review</button></>}>
    <div className="news-layout">
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <Panel kicker="STEP 1" title="Describe the trade">
          <div className="tool-grid">
            <InstrumentSelect items={ticker} value={c.inst} onChange={set("inst")}/>
            <label className="tool-field"><span>Direction</span><select className="tool-select" value={c.dir} onChange={(e) => set("dir")(e.target.value)}><option value="long">Long (buy)</option><option value="short">Short (sell)</option></select></label>
            <NumField label="Entry" value={c.entry} onChange={set("entry")} suffix={item?.priceUnit}/><NumField label="Stop-loss" value={c.stop} onChange={set("stop")} suffix={item?.priceUnit}/><NumField label="Take-profit" value={c.target} onChange={set("target")} suffix={item?.priceUnit}/>
            <NumField label="Risk on this trade" value={c.tradeRisk} onChange={set("tradeRisk")} suffix="%"/><NumField label="Already lost today" value={c.lossToday} onChange={set("lossToday")} suffix="%" hint="% of account"/>
          </div>
        </Panel>
        <Panel kicker="STEP 2" title="Live market checks" meta="Automatic">
          {auto.map((a) => <div key={a.id} className={`tool-check is-auto ${a.status === "pass" ? "is-done" : ""}`}><span className={`tool-pill is-${a.status === "pass" ? "good" : a.status === "warn" ? "warn" : a.status === "fail" ? "bad" : ""}`} style={{ margin: 0, minWidth: 44, textAlign: "center" }}>{a.status === "na" ? "N/A" : a.status.toUpperCase()}</span><span><b>{a.title}{a.critical && <span className="tool-pill">CRITICAL</span>}</b><small>{a.detail}</small></span></div>)}
        </Panel>
        <Panel kicker="STEP 3" title="Discipline checks" meta={`${MANUAL.filter((m) => manualDone.has(m.id)).length} / ${MANUAL.length}`}>
          {MANUAL.map((m) => <label key={m.id} className={`tool-check ${manualDone.has(m.id) ? "is-done" : ""}`}><input type="checkbox" checked={manualDone.has(m.id)} onChange={() => toggle(m.id)}/><span><b>{m.title}</b><small>{m.hint}</small></span></label>)}
          <div className="tool-actions"><button type="button" className="finance-outline-button" onClick={() => setC((p) => ({ ...p, done: [] }))}>Clear discipline checks</button></div>
        </Panel>
      </div>
      <aside className="news-side">
        <Panel kicker="VERDICT" title={verdict.label}>
          <div className="tool-score">
            <svg className="tool-ring" viewBox="0 0 100 100" role="img" aria-label={`Score ${score}%`}><circle cx="50" cy="50" r="40" fill="none" stroke="var(--finance-border)" strokeWidth="9"/><circle cx="50" cy="50" r="40" fill="none" stroke={ringColor} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(score / 100) * circ} ${circ}`} transform="rotate(-90 50 50)"/><text x="50" y="56" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--finance-text)">{score}%</text></svg>
            <div className="tool-verdict"><span>Checklist score</span></div>
          </div>
          {blockers.length > 0 && <div className="tool-flags">{blockers.map((b) => <Flag key={b} tone="bad">Blocker: {b}</Flag>)}</div>}
          {!blockers.length && score < 85 && <div className="tool-flags"><Flag tone="warn">Complete the remaining checks or fix the warnings to reach a ready score.</Flag></div>}
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Calculators")}>Size this trade</button>
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Risk Planner")}>Edit risk plan</button>
        </Panel>
      </aside>
    </div>
  </Shell>;
}

/* ================================== ACCOUNT AUDITOR ================================== */
type Trade = { t: number | null; symbol: string; side: string; pnl: number; size: number | null };
function splitCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = [",", ";", "\t"].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === delim) { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
function parseTrades(text: string): { trades: Trade[]; error?: string } {
  const rows = splitCsv(text.trim());
  if (rows.length < 2) return { trades: [], error: "Paste a CSV with a header row and at least one trade." };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const find = (...res: RegExp[]) => head.findIndex((h) => res.some((r) => r.test(h)));
  const iPnl = find(/^(net )?(p\/?l|pnl|profit|net profit|realized.*|result|gain)/, /profit/), iSym = find(/symbol|instrument|pair|ticker|market|item/), iSide = find(/^(type|side|direction|action)$/, /side|direction/), iTime = find(/close.?time|exit.?time|time.?close|closed|^date/, /time|date/), iSize = find(/size|volume|lots?|qty|quantity/), iFee = find(/commission|fee/), iSwap = find(/swap|rollover/);
  if (iPnl < 0) return { trades: [], error: "No profit column found. Include a header such as Profit, P/L or PnL." };
  const trades: Trade[] = [];
  for (const r of rows.slice(1)) {
    const pnl = num(r[iPnl]); if (!ok(pnl)) continue;
    const extra = (iFee >= 0 && ok(num(r[iFee])) ? num(r[iFee]) : 0) + (iSwap >= 0 && ok(num(r[iSwap])) ? num(r[iSwap]) : 0);
    const raw = iTime >= 0 ? String(r[iTime] ?? "").trim().replace(/^(\d{4})\.(\d{2})\.(\d{2})/, "$1-$2-$3") : "";
    const t = raw ? Date.parse(raw) : NaN;
    const side = iSide >= 0 ? String(r[iSide] ?? "").trim().toLowerCase() : "";
    if (/balance|deposit|withdraw|credit/.test(side)) continue;
    trades.push({ t: ok(t) ? t : null, symbol: iSym >= 0 ? String(r[iSym] ?? "").trim().toUpperCase() || "UNKNOWN" : "UNKNOWN", side, pnl: pnl + extra, size: iSize >= 0 && ok(num(r[iSize])) ? num(r[iSize]) : null });
  }
  if (!trades.length) return { trades, error: "No valid trades were found. Check that the profit column has numbers." };
  trades.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  return { trades };
}
function sampleCsv(): string {
  let a = 7; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const syms = ["EURUSD", "GBPUSD", "XAUUSD", "BTCUSDT", "USDJPY"]; const lines = ["Close Time,Symbol,Type,Volume,Profit,Commission"];
  const start = Date.now() - 70 * 86_400_000;
  for (let i = 0; i < 90; i++) {
    const d = new Date(start + i * 0.78 * 86_400_000 + Math.floor(rnd() * 12) * 3_600_000 + 8 * 3_600_000);
    const win = rnd() < 0.46, vol = rnd() < 0.15 ? 1 : 0.3;
    const pnl = win ? 40 + rnd() * 120 : -(45 + rnd() * 70) * (vol === 1 ? 1.8 : 1);
    lines.push(`${d.toISOString().slice(0, 19).replace("T", " ")},${syms[Math.floor(rnd() * 5)]},${rnd() < 0.5 ? "buy" : "sell"},${vol},${pnl.toFixed(2)},-2.5`);
  }
  return lines.join("\n");
}

export function AccountAuditor({ selectedCurrency, onAsk }: Props) {
  const [text, setText] = useState("");
  const [startBal, setStartBal] = useState("10000");
  const [error, setError] = useState("");
  const [trades, setTrades] = useState<Trade[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const analyze = (source: string) => { const r = parseTrades(source); setError(r.error ?? ""); setTrades(r.trades); };
  const onFile = (file: File | undefined) => { if (!file) return; if (file.size > 5_000_000) { setError("File is over 5 MB. Export a shorter date range."); return; } const reader = new FileReader(); reader.onload = () => { const s = String(reader.result ?? ""); setText(s.slice(0, 400_000)); analyze(s); }; reader.readAsText(file); };

  const st = useMemo(() => {
    if (!trades.length) return null;
    const wins = trades.filter((t) => t.pnl > 0), losses = trades.filter((t) => t.pnl < 0);
    const gw = wins.reduce((a, t) => a + t.pnl, 0), gl = Math.abs(losses.reduce((a, t) => a + t.pnl, 0)), net = gw - gl;
    const avgW = wins.length ? gw / wins.length : 0, avgL = losses.length ? gl / losses.length : 0, wr = wins.length / trades.length;
    const start = ok(num(startBal)) ? num(startBal) : 0;
    let eq = start, peak = start, maxDd = 0, maxDdPct = 0, curW = 0, curL = 0, bestW = 0, bestL = 0; const curve = [start];
    for (const t of trades) { eq += t.pnl; curve.push(eq); if (eq > peak) peak = eq; const dd = peak - eq; if (dd > maxDd) { maxDd = dd; maxDdPct = peak > 0 ? dd / peak : 0; } if (t.pnl > 0) { curW++; curL = 0; bestW = Math.max(bestW, curW); } else if (t.pnl < 0) { curL++; curW = 0; bestL = Math.max(bestL, curL); } }
    const group = (key: (t: Trade) => string | null) => { const m = new Map<string, { n: number; w: number; net: number }>(); for (const t of trades) { const k = key(t); if (!k) continue; const g = m.get(k) ?? { n: 0, w: 0, net: 0 }; g.n++; g.net += t.pnl; if (t.pnl > 0) g.w++; m.set(k, g); } return [...m.entries()].map(([k, v]) => ({ k, ...v })); };
    const bySymbol = group((t) => t.symbol).sort((a, b) => b.net - a.net);
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const byDay = group((t) => (t.t ? days[new Date(t.t).getDay()] : null)).sort((a, b) => days.indexOf(a.k) - days.indexOf(b.k));
    const byHour = group((t) => (t.t ? `${String(new Date(t.t).getHours()).padStart(2, "0")}:00` : null)).sort((a, b) => a.net - b.net);
    const perDay = group((t) => (t.t ? new Date(t.t).toDateString() : null));
    const sizes = trades.filter((t) => t.size != null); let revenge = 0;
    for (let i = 1; i < trades.length; i++) { const p = trades[i - 1], c = trades[i]; if (p.pnl < 0 && p.t && c.t && c.t - p.t < 10 * 60_000 && p.size && c.size && c.size > p.size * 1.5) revenge++; }
    const flags: { tone: "good" | "warn" | "bad" | "info"; text: string }[] = [];
    const pf = gl > 0 ? gw / gl : Infinity, exp = net / trades.length;
    if (trades.length < 30) flags.push({ tone: "info", text: `Only ${trades.length} trades: results are statistically weak. Aim for 100+ before trusting the numbers.` });
    if (pf < 1) flags.push({ tone: "bad", text: `Profit factor is ${fmt(pf, 2)} (below 1): the account is losing money overall.` }); else if (pf >= 1.5) flags.push({ tone: "good", text: `Profit factor is ${fmt(pf, 2)}, a healthy edge if it holds on more trades.` });
    if (avgL > avgW * 1.2 && wr < 0.6) flags.push({ tone: "bad", text: `Average loss (${fmt(avgL)}) is bigger than the average win (${fmt(avgW)}) while win rate is ${fmt(wr * 100, 0)}%. Cut losers sooner or let winners run.` });
    if (revenge >= 2) flags.push({ tone: "bad", text: `${revenge} times you re-entered within 10 minutes of a loss with a much bigger size, which is a classic revenge-trading pattern.` });
    const topSym = bySymbol.slice().sort((a, b) => b.n - a.n)[0]; if (topSym && trades.length >= 20 && topSym.n / trades.length > 0.6) flags.push({ tone: "warn", text: `${fmt((topSym.n / trades.length) * 100, 0)}% of trades are ${topSym.k}: results depend heavily on one market.` });
    const busy = perDay.slice().sort((a, b) => b.n - a.n)[0]; if (busy && busy.n >= 10) flags.push({ tone: "warn", text: `Up to ${busy.n} trades in one day: overtrading often raises costs and mistakes.` });
    const worstH = byHour.find((h) => h.n >= 5 && h.net < 0); if (worstH) flags.push({ tone: "info", text: `Your weakest hour is ${worstH.k} (${worstH.n} trades, net ${money(worstH.net)}). Consider avoiding it.` });
    if (maxDdPct > 0.2) flags.push({ tone: "warn", text: `Maximum drawdown reached ${fmt(maxDdPct * 100, 1)}% of peak equity.` });
    if (bestL >= 6) flags.push({ tone: "info", text: `Longest losing streak: ${bestL}. Make sure your risk per trade can survive that.` });
    if (!flags.length) flags.push({ tone: "good", text: "No major red flags found in this data." });
    return { n: trades.length, net, wr, avgW, avgL, pf, exp, maxDd, maxDdPct, bestW, bestL, best: Math.max(...trades.map((t) => t.pnl)), worst: Math.min(...trades.map((t) => t.pnl)), curve, bySymbol, byDay, byHour, flags, payoff: avgL ? avgW / avgL : NaN, sizes: sizes.length };
  }, [trades, startBal]);

  const chart = useMemo(() => {
    if (!st) return null;
    const W = 700, H = 180, pad = 8, lo = Math.min(...st.curve), hi = Math.max(...st.curve);
    const x = (i: number) => pad + (i / Math.max(1, st.curve.length - 1)) * (W - pad * 2), y = (v: number) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - pad * 2);
    const d = st.curve.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
    return { W, H, d, area: `${d} L ${x(st.curve.length - 1)} ${H} L ${x(0)} ${H} Z`, up: st.curve[st.curve.length - 1] >= st.curve[0] };
  }, [st]);

  const ask = () => st && onAsk(`Audit my trading account like a coach (research only, not financial advice).\nTrades ${st.n}, net ${st.net.toFixed(2)} ${selectedCurrency}, win rate ${(st.wr * 100).toFixed(0)}%, profit factor ${fmt(st.pf, 2)}, expectancy ${st.exp.toFixed(2)}/trade, avg win ${st.avgW.toFixed(2)}, avg loss ${st.avgL.toFixed(2)}, max drawdown ${(st.maxDdPct * 100).toFixed(1)}%, longest losing streak ${st.bestL}.\nBy symbol: ${st.bySymbol.slice(0, 5).map((s) => `${s.k} ${s.n} trades net ${s.net.toFixed(0)}`).join("; ")}.\nFlags: ${st.flags.map((f) => f.text).join(" | ")}\nGive the 3 most important changes to improve consistency.`);
  const cls = (n: number) => (n > 0 ? "tool-pos" : n < 0 ? "tool-neg" : "");

  return <Shell title="Account" accent="Auditor" subtitle="Upload or paste your trade history (MT4/MT5, cTrader or any CSV with a profit column) to find your edge and your leaks. Files are analysed in your browser and are not uploaded."
    actions={st ? <button type="button" className="finance-outline-button" onClick={ask}><Sparkles size={14}/> AI audit</button> : undefined}>
    <Panel kicker="STEP 1" title="Load your trade history">
      <div className="tool-drop">
        <Upload size={20}/><p style={{ margin: "8px 0 12px" }}>CSV needs a header row with a <b>Profit / P&amp;L</b> column. Optional: Symbol, Type, Volume, Close time, Commission, Swap.</p>
        <input ref={fileRef} type="file" accept=".csv,.txt,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])}/>
        <button type="button" className="finance-outline-button" onClick={() => fileRef.current?.click()}>Choose CSV file</button>
        <button type="button" className="finance-outline-button" onClick={() => { const s = sampleCsv(); setText(s); analyze(s); }}>Load sample data</button>
      </div>
      <div className="tool-grid" style={{ marginTop: 14 }}><NumField label="Starting balance" value={startBal} onChange={setStartBal} suffix={selectedCurrency} hint="Used for the equity curve and drawdown %"/></div>
      <label className="tool-field" style={{ marginTop: 14 }}><span>Or paste CSV text</span><textarea className="intel-textarea" rows={4} value={text} onChange={(e) => setText(e.target.value.slice(0, 400_000))} placeholder={"Close Time,Symbol,Type,Volume,Profit\n2026-11-02 09:15:00,EURUSD,buy,0.3,52.40"}/></label>
      <div className="tool-actions"><button type="button" className="finance-outline-button" onClick={() => analyze(text)} disabled={!text.trim()}>Analyse trades</button><button type="button" className="finance-outline-button" onClick={() => { setText(""); setTrades([]); setError(""); }}>Clear</button></div>
      {error && <div className="tool-flags"><Flag tone="bad">{error}</Flag></div>}
    </Panel>
    {!st ? <Panel kicker="RESULTS" title="Your audit will appear here"><Empty>Load your trades or try the sample data to see win rate, profit factor, drawdown, best and worst markets and behaviour flags.</Empty></Panel> : <>
      <div className="tool-results" style={{ marginTop: 0 }}>
        <Stat label="Net result" value={money(st.net)} sub={`${st.n} trades`} tone={st.net >= 0 ? "good" : "bad"}/>
        <Stat label="Win rate" value={`${fmt(st.wr * 100, 1)}%`} sub={`Payoff ${ok(st.payoff) ? fmt(st.payoff, 2) : "—"}×`}/>
        <Stat label="Profit factor" value={Number.isFinite(st.pf) ? fmt(st.pf, 2) : "∞"} sub="Gross profit ÷ gross loss" tone={st.pf >= 1.3 ? "good" : st.pf < 1 ? "bad" : "warn"}/>
        <Stat label="Expectancy" value={money(st.exp)} sub="Average per trade" tone={st.exp >= 0 ? "good" : "bad"}/>
        <Stat label="Max drawdown" value={money(-st.maxDd)} sub={`${fmt(st.maxDdPct * 100, 1)}% from peak`} tone={st.maxDdPct > 0.2 ? "bad" : undefined}/>
        <Stat label="Streaks" value={`${st.bestW}W / ${st.bestL}L`} sub="Longest win / loss run"/>
        <Stat label="Avg win / loss" value={`${fmt(st.avgW)} / ${fmt(st.avgL)}`} sub={`Best ${money(st.best)} · worst ${money(st.worst)}`}/>
      </div>
      <div className="news-layout">
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <Panel kicker="EQUITY" title="Account curve">{chart && <svg className="tool-chart" viewBox={`0 0 ${chart.W} ${chart.H}`} preserveAspectRatio="none" role="img" aria-label="Equity curve" style={{ height: 180 }}><path d={chart.area} fill={chart.up ? "#42ad98" : "#d47c80"} opacity=".1"/><path d={chart.d} fill="none" stroke={chart.up ? "#42ad98" : "#d47c80"} strokeWidth="2.2" vectorEffect="non-scaling-stroke"/></svg>}</Panel>
          <Panel kicker="MARKETS" title="Performance by symbol">
            <div className="tool-table-wrap"><table className="tool-table"><thead><tr><th>Symbol</th><th>Trades</th><th>Win rate</th><th>Net</th></tr></thead><tbody>{st.bySymbol.slice(0, 12).map((s) => <tr key={s.k}><td><b>{s.k}</b></td><td>{s.n}</td><td>{fmt((s.w / s.n) * 100, 0)}%</td><td className={cls(s.net)}>{money(s.net)}</td></tr>)}</tbody></table></div>
          </Panel>
          {st.byDay.length > 0 && <Panel kicker="TIMING" title="Performance by weekday">
            <div className="tool-table-wrap"><table className="tool-table"><thead><tr><th>Day</th><th>Trades</th><th>Win rate</th><th>Net</th></tr></thead><tbody>{st.byDay.map((s) => <tr key={s.k}><td><b>{s.k}</b></td><td>{s.n}</td><td>{fmt((s.w / s.n) * 100, 0)}%</td><td className={cls(s.net)}>{money(s.net)}</td></tr>)}</tbody></table></div>
          </Panel>}
        </div>
        <aside className="news-side"><Panel kicker="FINDINGS" title="Audit flags"><div className="tool-flags" style={{ marginTop: 0 }}>{st.flags.map((f, i) => <Flag key={i} tone={f.tone}>{f.text}</Flag>)}</div></Panel></aside>
      </div>
    </>}
  </Shell>;
}

/* ================================= CHART & STRATEGY AI ================================= */
type Candle = { time: string; open: number; high: number; low: number; close: number };
const sma = (v: number[], n: number) => v.map((_, i) => (i < n - 1 ? NaN : v.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));
function rsi14(c: number[]): number { if (c.length < 15) return NaN; let g = 0, l = 0; for (let i = c.length - 14; i < c.length; i++) { const d = c[i] - c[i - 1]; if (d >= 0) g += d; else l -= d; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); }
function atr14(p: Candle[]): number { if (p.length < 15) return NaN; let s = 0; for (let i = p.length - 14; i < p.length; i++) s += Math.max(p[i].high - p[i].low, Math.abs(p[i].high - p[i - 1].close), Math.abs(p[i].low - p[i - 1].close)); return s / 14; }
function levels(p: Candle[]): { support: number[]; resistance: number[] } {
  const sup: number[] = [], res: number[] = [], k = 4;
  for (let i = k; i < p.length - k; i++) { const w = p.slice(i - k, i + k + 1); if (p[i].high === Math.max(...w.map((x) => x.high))) res.push(p[i].high); if (p[i].low === Math.min(...w.map((x) => x.low))) sup.push(p[i].low); }
  return { support: sup, resistance: res };
}
const RANGES = [{ id: "24h", label: "24H" }, { id: "7d", label: "7D" }, { id: "30d", label: "30D" }] as const;

export function ChartAndStrategyAi({ selectedCurrency, onAsk, onNavigate }: Props) {
  const { ticker, updatedAt, convert } = useLiveMarkets(selectedCurrency, true);
  const [inst, setInst] = useState(""); const [range, setRange] = useState<"24h" | "7d" | "30d">("24h");
  const [pts, setPts] = useState<Candle[]>([]); const [unit, setUnit] = useState(selectedCurrency);
  const [loading, setLoading] = useState(false); const [err, setErr] = useState("");
  const item = ticker.find((t) => t.id === inst) ?? ticker[0] ?? null;
  const id = item?.id ?? "";
  const isPair = item?.kind === "PAIR";
  const { legs, loading: legsLoading } = useLegs(id, isPair, range, selectedCurrency, item?.market === "CRYPTO");
  const load = useCallback(async (silent: boolean) => {
    if (!id) return;
    if (!silent) { setLoading(true); setPts([]); }
    try {
      const res = await apiRequest<{ data: { points: Candle[]; currency?: string; providerError?: string } }>(`/user/market-data/chart/${encodeURIComponent(id)}?range=${range}&currency=${encodeURIComponent(selectedCurrency)}`);
      setPts(res.data?.points ?? []); setUnit(res.data?.currency || selectedCurrency); setErr(res.data?.providerError ?? "");
    } catch (e) { if (!silent) setErr(e instanceof Error ? e.message : "Unable to load chart data."); } finally { if (!silent) setLoading(false); }
  }, [id, range, selectedCurrency]);
  useEffect(() => { void load(false); const t = window.setInterval(() => { if (!document.hidden) void load(true); }, item?.market === "CRYPTO" ? 15_000 : 60_000); return () => window.clearInterval(t); }, [load, item?.market]);

  const an = useMemo(() => {
    if (pts.length < 20) return null;
    const closes = pts.map((p) => p.close), last = closes[closes.length - 1], s20 = sma(closes, 20), s50 = sma(closes, 50);
    const a20 = s20[s20.length - 1], a50 = s50[s50.length - 1], rs = rsi14(closes), at = atr14(pts), lv = levels(pts);
    const hi = Math.max(...pts.map((p) => p.high)), lo = Math.min(...pts.map((p) => p.low));
    const sup = lv.support.filter((x) => x < last).sort((a, b) => b - a)[0] ?? lo, resi = lv.resistance.filter((x) => x > last).sort((a, b) => a - b)[0] ?? hi;
    const trend = ok(a50) ? (last > a20 && a20 > a50 ? "up" : last < a20 && a20 < a50 ? "down" : "sideways") : last > a20 ? "up" : last < a20 ? "down" : "sideways";
    const chg = ((last - closes[0]) / closes[0]) * 100, atrPct = (at / last) * 100, pos = (last - lo) / (hi - lo || 1);
    const scen = (dir: "long" | "short") => { const entry = last, stop = dir === "long" ? Math.min(sup, entry - 1.5 * at) : Math.max(resi, entry + 1.5 * at), risk = Math.abs(entry - stop), target = dir === "long" ? entry + 2 * risk : entry - 2 * risk; return { dir, entry, stop, target, risk }; };
    return { closes, last, s20, s50, a20, a50, rs, at, atrPct, hi, lo, sup, resi, trend, chg, pos, long: scen("long"), short: scen("short"), supports: lv.support.slice(-3), resistances: lv.resistance.slice(-3) };
  }, [pts]);



  const trendLabel = an?.trend === "up" ? "Uptrend" : an?.trend === "down" ? "Downtrend" : "Sideways";
  const rsiTone = !an ? undefined : an.rs >= 70 ? "warn" : an.rs <= 30 ? "warn" : undefined;
  const sendToCalc = (s: { dir: string; entry: number; stop: number; target: number }) => {
    try { const raw = window.localStorage.getItem("twai.calc.v1"); const cur = raw ? JSON.parse(raw) : {}; window.localStorage.setItem("twai.calc.v1", JSON.stringify({ ...cur, entry: String(Number(s.entry.toPrecision(7))), stop: String(Number(s.stop.toPrecision(7))), target: String(Number(s.target.toPrecision(7))), dir: s.dir })); } catch { /* storage blocked */ }
    onNavigate("Calculators");
  };
  const ask = () => an && item && onAsk(`Build a clear trading strategy outline for ${item.name} (${item.symbol}) from this live technical snapshot (research only, not financial advice).\nTimeframe window: ${range}. Price ${fmt(an.last)} ${unit}, change ${an.chg.toFixed(2)}%.\nTrend: ${trendLabel} (SMA20 ${fmt(an.a20)}, SMA50 ${ok(an.a50) ? fmt(an.a50) : "n/a"}). RSI14 ${ok(an.rs) ? an.rs.toFixed(0) : "n/a"}. ATR14 ${fmt(an.at)} (${an.atrPct.toFixed(2)}% of price).\nNearest support ${fmt(an.sup)}, resistance ${fmt(an.resi)}. Range ${fmt(an.lo)}–${fmt(an.hi)}.\nGive: bias, an entry idea, stop logic, targets, invalidation and risks. Mention what could change the view.`);

  const signalChartContext = useMemo(() => {
    if (!item) return "";
    const candleRows = pts.slice(-32).map((c) => `${c.time} O:${c.open} H:${c.high} L:${c.low} C:${c.close}`).join(" | ");
    const pairRows = isPair ? legs.map((leg) => `${leg.role} ${leg.asset}: price=${leg.price ?? "n/a"} ${leg.unit}; source=${leg.source}; samples=${leg.points.slice(-12).join(",") || "none"}`).join("\n") : "Not a pair instrument.";
    const technical = an ? `Computed snapshot: trend=${trendLabel}; RSI14=${ok(an.rs) ? an.rs.toFixed(2) : "n/a"}; ATR14=${ok(an.at) ? an.at : "n/a"}; support=${an.sup}; resistance=${an.resi}; latest=${an.last} ${unit}.` : "Technical indicators are not available; fewer than 20 usable candles or missing values.";
    return [
      `Instrument=${item.name} (${item.symbol}); market=${item.market}; instrumentKind=${item.kind}.`,
      `Existing chart range=${range}; OHLC rows returned=${pts.length}. Candle interval must be inferred from timestamp cadence and must match the selected signal timeframe before drawing timeframe-specific conclusions.`,
      `Recent OHLC rows: ${candleRows || "none available"}.`,
      technical,
      `Existing pair-leg chart context:\n${pairRows}`
    ].join("\n").slice(0, 3400);
  }, [item, pts, isPair, legs, an, trendLabel, range, unit]);
  const signalChartLabel = item
    ? `${item.symbol} · ${range.toUpperCase()} live chart · ${pts.length} OHLC rows${isPair ? ` · ${legs.length} pair legs` : ""}`
    : "Select an instrument to connect its existing chart";

  // Keep the latest chart snapshot available to the dedicated Signal Analysis page.
  // It stays in this browser tab and is never written into the AI chat transcript.
  useEffect(() => {
    if (!item || !signalChartContext) return;
    try {
      sessionStorage.setItem("twai-latest-signal-chart-context", JSON.stringify({
        symbolId: id,
        chartContext: signalChartContext,
        chartContextLabel: signalChartLabel,
        savedAt: new Date().toISOString(),
      }));
    } catch { /* session storage is optional */ }
  }, [id, item, signalChartContext, signalChartLabel]);

  return <>
  <Shell title="Chart &" accent="Strategy AI" subtitle="A live chart with trend, momentum, volatility and support/resistance computed from real candles, plus rule-based trade scenarios you can send straight to the calculators." live={updatedAt}
    onRefresh={() => void load(true)} actions={<button type="button" className="finance-outline-button" onClick={ask} disabled={!an}><Sparkles size={14}/> AI strategy</button>}>
    <div className="news-toolbar">
      <div style={{ minWidth: 260 }}><InstrumentSelect items={ticker} value={item?.id ?? ""} onChange={setInst}/></div>
      <Tabs items={RANGES.map((r) => ({ id: r.id, label: r.label }))} value={range} onChange={setRange}/>
    </div>
    <div className="news-layout">
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <Panel kicker="LIVE CHART" title={item ? `${item.name} · ${item.symbol}` : "Select an instrument"} meta={an ? `${trendLabel} · ${an.chg >= 0 ? "+" : ""}${an.chg.toFixed(2)}%` : ""}>
          {loading && <Empty>Loading live candles…</Empty>}
          {!loading && !an && <Empty>{err || "Not enough live candle data yet for this instrument and range (at least 20 candles are needed). Try another range."}</Empty>}
          {an && <InteractiveSingleChart key={`${id}-${range}`} series={[
            { id: "price", label: "Price", color: an.chg >= 0 ? "#32d583" : "#ff647a", values: an.closes, width: 2.4 },
            { id: "sma20", label: "SMA 20", color: "#e0a145", values: an.s20, width: 1.7 },
            { id: "sma50", label: "SMA 50", color: "#8b6fd0", values: an.s50, width: 1.7 },
          ]} timestamps={pts.map((point) => point.time)} references={[
            { id: "resistance", label: `Resistance ${fmt(an.resi)}`, value: an.resi, color: "#ff647a", dash: true },
            { id: "support", label: `Support ${fmt(an.sup)}`, value: an.sup, color: "#32d583", dash: true },
          ]} unit={unit} height={300} ariaLabel="Interactive price chart with moving averages, support and resistance"/>}
        </Panel>
        {/* TWAI_V18_ADDITIVE_PAIR_CHARTS: PairLegs now renders original separate leg charts plus combined overlay. */}
        {isPair && item && <Panel kicker="PAIR CHARTS + OVERLAY" title={`${item.symbol} · separate legs and combined view`} meta={range.toUpperCase()}>
          <PairLegs instrumentId={item.id} market={item.market} legs={legs} loading={legsLoading} convert={convert} selectedCurrency={selectedCurrency} pair={item.symbol} range={range}/>
          <p className="finance-side-helper" style={{ marginTop: 10 }}>Both original separate asset charts are preserved above the added combined view. In the combined view, pink tracks the base asset and yellow tracks the quote asset.</p>
        </Panel>}
        {an && <Panel kicker="SCENARIOS" title="Rule-based trade ideas (educational)" meta="ATR-based stops · 1:2 targets">
          <div className="tool-split">
            {([an.long, an.short] as const).map((s) => { const withTrend = (s.dir === "long" && an.trend === "up") || (s.dir === "short" && an.trend === "down"); return <div className="intel-impact-card" key={s.dir} style={{ gap: 8 }}>
              <div><b>{s.dir === "long" ? "Long scenario" : "Short scenario"}</b><span className={`tool-pill ${withTrend ? "is-good" : "is-warn"}`}>{withTrend ? "WITH TREND" : an.trend === "sideways" ? "RANGE TRADE" : "AGAINST TREND"}</span></div>
              <table className="tool-table"><tbody><tr><td>Entry</td><td>{fmt(s.entry, 5)}</td></tr><tr><td>Stop-loss</td><td className="tool-neg">{fmt(s.stop, 5)}</td></tr><tr><td>Target (2R)</td><td className="tool-pos">{fmt(s.target, 5)}</td></tr><tr><td>Risk distance</td><td>{fmt(s.risk, 5)} ({fmt((s.risk / s.entry) * 100, 2)}%)</td></tr></tbody></table>
              <button type="button" className="finance-outline-button" onClick={() => sendToCalc(s)}>Size it in Calculators</button>
            </div>; })}
          </div>
          <div className="tool-flags">
            {an.rs >= 70 && <Flag tone="warn">RSI is {an.rs.toFixed(0)} (overbought): chasing a long here carries pullback risk.</Flag>}
            {an.rs <= 30 && <Flag tone="warn">RSI is {an.rs.toFixed(0)} (oversold): chasing a short here carries bounce risk.</Flag>}
            {an.atrPct > 1.5 && <Flag tone="warn">Volatility is high (ATR {an.atrPct.toFixed(2)}% of price); use smaller size.</Flag>}
            <Flag tone="info">Scenarios come from simple rules (trend vs moving averages, ATR stop, nearest swing level), not predictions. Always confirm with your own plan and the Pre-Trade Checklist.</Flag>
          </div>
        </Panel>}
      </div>
      <aside className="news-side">
        {an && <Panel kicker="SNAPSHOT" title="Technical readings">
          <div className="tool-results" style={{ marginTop: 0, gridTemplateColumns: "1fr 1fr" }}>
            <Stat label="Last price" value={fmt(an.last, 5)} sub={unit}/><Stat label="Trend" value={trendLabel} tone={an.trend === "up" ? "good" : an.trend === "down" ? "bad" : undefined}/>
            <Stat label="RSI 14" value={ok(an.rs) ? an.rs.toFixed(0) : "—"} sub={an.rs >= 70 ? "Overbought" : an.rs <= 30 ? "Oversold" : "Neutral"} tone={rsiTone}/><Stat label="ATR 14" value={fmt(an.at, 5)} sub={`${an.atrPct.toFixed(2)}% of price`}/>
            <Stat label="Range high" value={fmt(an.hi, 5)}/><Stat label="Range low" value={fmt(an.lo, 5)}/>
            <Stat label="Range position" value={`${Math.round(an.pos * 100)}%`} sub="0% = low, 100% = high"/><Stat label="SMA 20 / 50" value={`${fmt(an.a20)} / ${ok(an.a50) ? fmt(an.a50) : "—"}`}/>
          </div>
        </Panel>}
        <Panel kicker="NEXT" title="Before you trade">
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Pre-Trade Checklist")}>Pre-trade checklist</button>
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Risk Planner")}>Risk planner</button>
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Why Market Moving?")}>Why is it moving?</button>
        </Panel>
      </aside>
    </div>
  </Shell></>;
}
