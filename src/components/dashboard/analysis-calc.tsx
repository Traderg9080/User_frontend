"use client";

import { useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { useLiveMarkets } from "@/lib/use-live-fx";
import { apiRequest } from "@/services/api-client";
import { Panel, Shell } from "./market-intel";
import { Field, Flag, InstrumentSelect, NumField, Stat, Tabs, fmt, money, num, ok, useStored } from "./analysis-common";

type Props = { selectedCurrency: string; onAsk: (prompt: string) => void; onNavigate: (page: string) => void };

/* ================================== CALCULATORS ================================== */
type Tab = "size" | "rr" | "pnl" | "margin" | "pips" | "pivot";
const TABS: { id: Tab; label: string }[] = [{ id: "size", label: "Position size" }, { id: "rr", label: "Risk / reward" }, { id: "pnl", label: "Profit & loss" }, { id: "margin", label: "Margin" }, { id: "pips", label: "Pip value" }, { id: "pivot", label: "Pivot points" }];
const DEFAULTS = { balance: "10000", riskPct: "1", entry: "", stop: "", target: "", exit: "", units: "10000", fees: "0", leverage: "30", pipSize: "0.0001", dir: "long", high: "", low: "", close: "" };

export function Calculators({ selectedCurrency, onAsk }: Props) {
  const { ticker, updatedAt, convert } = useLiveMarkets(selectedCurrency, true);
  const [tab, setTab] = useState<Tab>("size");
  const [f, setF] = useStored("twai.calc.v1", DEFAULTS);
  const [inst, setInst] = useState("");
  const [note, setNote] = useState("");
  const set = (k: keyof typeof DEFAULTS) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const item = ticker.find((t) => t.id === inst) ?? null;
  const unit = item ? item.priceUnit : "";

  const useLive = () => { if (item?.lastPrice != null) { setF((p) => ({ ...p, entry: String(Number(item.lastPrice!.toPrecision(7))), pipSize: /JPY/i.test(item.symbol) ? "0.01" : item.market === "CRYPTO" ? "1" : "0.0001" })); setNote(`Entry filled with the live ${item.symbol} price (${fmt(item.lastPrice)} ${item.priceUnit}).`); } };
  const useRange = async () => {
    if (!item) return;
    try {
      const res = await apiRequest<{ data: { points: { high: number; low: number; close: number }[] } }>(`/user/market-data/chart/${encodeURIComponent(item.id)}?range=24h`);
      const pts = res.data?.points ?? [];
      if (pts.length < 2) throw new Error("no data");
      setF((p) => ({ ...p, high: String(Number(Math.max(...pts.map((x) => x.high)).toPrecision(7))), low: String(Number(Math.min(...pts.map((x) => x.low)).toPrecision(7))), close: String(Number(pts[pts.length - 1].close.toPrecision(7))) }));
      setNote("Pivot inputs filled from the live 24h range.");
    } catch { setNote("Live 24h range is unavailable right now; enter high, low and close manually."); }
  };

  const balance = num(f.balance), riskPct = num(f.riskPct), entry = num(f.entry), stop = num(f.stop), target = num(f.target), exit = num(f.exit), units = num(f.units), fees = num(f.fees), lev = num(f.leverage), pip = num(f.pipSize);
  const long = f.dir === "long";

  const size = useMemo(() => {
    const riskAmt = balance * (riskPct / 100), dist = Math.abs(entry - stop);
    const u = riskAmt / dist;
    return { riskAmt, dist, units: u, lots: u / 100000, value: u * entry, valid: ok(riskAmt) && ok(dist) && dist > 0 && ok(entry) };
  }, [balance, riskPct, entry, stop]);
  const rr = useMemo(() => {
    const risk = Math.abs(entry - stop), reward = Math.abs(target - entry), r = reward / risk;
    const sane = (target > entry) === (entry > stop);
    return { risk, reward, r, be: 1 / (1 + r), valid: ok(risk) && ok(reward) && risk > 0, sane };
  }, [entry, stop, target]);
  const pnl = useMemo(() => {
    const diff = (long ? exit - entry : entry - exit) * units, net = diff - (ok(fees) ? fees : 0), cost = entry * units;
    return { gross: diff, net, pct: (net / cost) * 100, valid: ok(entry) && ok(exit) && ok(units) };
  }, [entry, exit, units, fees, long]);
  const margin = useMemo(() => {
    const notional = units * entry, req = notional / lev;
    return { notional, req, pct: (req / balance) * 100, free: balance - req, valid: ok(notional) && ok(lev) && lev > 0 };
  }, [units, entry, lev, balance]);
  const pips = useMemo(() => ({ perPip: units * pip, stopPips: Math.abs(entry - stop) / pip, targetPips: Math.abs(target - entry) / pip, valid: ok(units) && ok(pip) && pip > 0 }), [units, pip, entry, stop, target]);
  const pivots = useMemo(() => {
    const h = num(f.high), l = num(f.low), c = num(f.close), p = (h + l + c) / 3;
    return { p, r1: 2 * p - l, r2: p + (h - l), r3: h + 2 * (p - l), s1: 2 * p - h, s2: p - (h - l), s3: l - 2 * (h - p), valid: ok(h) && ok(l) && ok(c) && h >= l };
  }, [f.high, f.low, f.close]);

  const ask = () => onAsk(`Review this trade plan for risk (research only, not financial advice).\nInstrument: ${item ? `${item.name} (${item.symbol})` : "n/a"}\nBalance: ${f.balance}, risk ${f.riskPct}% , entry ${f.entry || "n/a"}, stop ${f.stop || "n/a"}, target ${f.target || "n/a"}.\nPosition size: ${size.valid ? `${fmt(size.units)} units (risking ${fmt(size.riskAmt)})` : "n/a"}; R:R ${rr.valid ? rr.r.toFixed(2) : "n/a"}.\nWhat are the weak points of this plan and what should I double-check?`);
  const live = item ? <span className="finance-section-meta">Live: {fmt(convert(item.lastPrice, item.priceUnit).value)} {selectedCurrency}</span> : null;

  return <Shell className="analysis-suite" title="Trading" accent="Calculators" subtitle="Position size, risk/reward, P&L, margin, pip value and pivot points, with optional live prices from your market list." live={updatedAt}
    actions={<button type="button" className="finance-outline-button" onClick={ask}><Sparkles size={14}/> AI review</button>}>
    <Panel kicker="TOOLKIT" title="Choose a calculator">
      <Tabs items={TABS} value={tab} onChange={setTab}/>
      <div className="tool-grid" style={{ marginBottom: 14 }}>
        <InstrumentSelect items={ticker} value={inst} onChange={setInst} label="Live instrument (optional)"/>
        <Field label="Live price helper"><span className="tool-actions" style={{ marginTop: 0 }}>
          <button type="button" className="finance-outline-button" onClick={useLive} disabled={!item}>Use live price</button>
          {tab === "pivot" && <button type="button" className="finance-outline-button" onClick={() => void useRange()} disabled={!item}>Use 24h range</button>}
          {live}
        </span></Field>
      </div>
      {note && <Flag tone="info">{note}</Flag>}

      {tab === "size" && <><div className="tool-grid">
        <NumField label="Account balance" value={f.balance} onChange={set("balance")} suffix={selectedCurrency}/>
        <NumField label="Risk per trade" value={f.riskPct} onChange={set("riskPct")} suffix="%" hint="Most traders keep this at 0.5–2%"/>
        <NumField label="Entry price" value={f.entry} onChange={set("entry")} suffix={unit}/>
        <NumField label="Stop-loss price" value={f.stop} onChange={set("stop")} suffix={unit}/>
      </div>
      {size.valid ? <><div className="tool-results">
        <Stat label="Position size" value={`${fmt(size.units, 2)} units`} sub={`${fmt(size.lots, 3)} standard lots (100k)`}/>
        <Stat label="Amount at risk" value={money(size.riskAmt)} sub={`${fmt(riskPct)}% of balance`} tone={riskPct > 2 ? "warn" : undefined}/>
        <Stat label="Stop distance" value={fmt(size.dist, 5)} sub={`${fmt((size.dist / entry) * 100, 3)}% of entry`}/>
        <Stat label="Position value" value={money(size.value)} sub={`${fmt(size.value / balance, 2)}× your balance`}/>
      </div><div className="tool-flags">
        {riskPct > 2 && <Flag tone={riskPct > 5 ? "bad" : "warn"}>{riskPct}% risk per trade is aggressive; a short losing streak would cause a deep drawdown.</Flag>}
        {size.value > balance * 10 && <Flag tone="warn">Position value is over 10× your balance, so check that your broker leverage and margin allow this.</Flag>}
        <Flag tone="info">Direction: {entry > stop ? "long (stop below entry)" : "short (stop above entry)"}. Units are in the instrument's base currency; convert to lots for your broker.</Flag>
      </div></> : <Flag tone="info">Enter an entry and a stop-loss price (different values) to size the position.</Flag>}</>}

      {tab === "rr" && <><div className="tool-grid">
        <NumField label="Entry price" value={f.entry} onChange={set("entry")} suffix={unit}/><NumField label="Stop-loss price" value={f.stop} onChange={set("stop")} suffix={unit}/><NumField label="Take-profit price" value={f.target} onChange={set("target")} suffix={unit}/>
      </div>
      {rr.valid ? <><div className="tool-results">
        <Stat label="Risk : Reward" value={`1 : ${fmt(rr.r, 2)}`} tone={rr.r >= 2 ? "good" : rr.r < 1 ? "bad" : "warn"}/>
        <Stat label="Break-even win rate" value={`${fmt(rr.be * 100, 1)}%`} sub="Win rate needed to break even before fees"/>
        <Stat label="Risk distance" value={fmt(rr.risk, 5)}/><Stat label="Reward distance" value={fmt(rr.reward, 5)}/>
      </div><div className="tool-flags">
        {!rr.sane && <Flag tone="bad">Your stop and target are on the same side of entry. Check the direction.</Flag>}
        {rr.sane && rr.r < 1.5 && <Flag tone="warn">Reward is under 1.5× the risk, so you need a high win rate to make this pay.</Flag>}
        {rr.sane && rr.r >= 2 && <Flag tone="good">Reward is at least 2× risk: you can be right less than {fmt(rr.be * 100, 0)}% of the time and still break even.</Flag>}
      </div></> : <Flag tone="info">Enter entry, stop-loss and take-profit prices.</Flag>}</>}

      {tab === "pnl" && <><div className="tool-grid">
        <Field label="Direction"><select className="tool-select" value={f.dir} onChange={(e) => set("dir")(e.target.value)}><option value="long">Long (buy)</option><option value="short">Short (sell)</option></select></Field>
        <NumField label="Entry price" value={f.entry} onChange={set("entry")} suffix={unit}/><NumField label="Exit price" value={f.exit} onChange={set("exit")} suffix={unit}/>
        <NumField label="Units" value={f.units} onChange={set("units")}/><NumField label="Fees / spread cost" value={f.fees} onChange={set("fees")} suffix={selectedCurrency}/>
      </div>
      {pnl.valid ? <div className="tool-results">
        <Stat label="Net profit / loss" value={money(pnl.net)} tone={pnl.net >= 0 ? "good" : "bad"}/><Stat label="Gross" value={money(pnl.gross)} tone={pnl.gross >= 0 ? "good" : "bad"}/><Stat label="Return on position" value={`${pnl.pct >= 0 ? "+" : ""}${fmt(pnl.pct, 3)}%`} tone={pnl.pct >= 0 ? "good" : "bad"}/>
      </div> : <Flag tone="info">Enter entry, exit and units.</Flag>}</>}

      {tab === "margin" && <><div className="tool-grid">
        <NumField label="Account balance" value={f.balance} onChange={set("balance")} suffix={selectedCurrency}/><NumField label="Entry / current price" value={f.entry} onChange={set("entry")} suffix={unit}/>
        <NumField label="Units" value={f.units} onChange={set("units")}/><NumField label="Leverage" value={f.leverage} onChange={set("leverage")} suffix="×"/>
      </div>
      {margin.valid ? <><div className="tool-results">
        <Stat label="Required margin" value={money(margin.req)} sub={`${fmt(margin.pct, 1)}% of balance`} tone={margin.pct > 50 ? "bad" : margin.pct > 25 ? "warn" : undefined}/>
        <Stat label="Position value" value={money(margin.notional)}/><Stat label="Free balance after margin" value={money(margin.free)} tone={margin.free < 0 ? "bad" : undefined}/>
      </div><div className="tool-flags">{margin.pct > 25 && <Flag tone={margin.pct > 50 ? "bad" : "warn"}>This trade locks up {fmt(margin.pct, 0)}% of your account as margin, leaving little room for drawdown.</Flag>}</div></> : <Flag tone="info">Enter price, units and leverage.</Flag>}</>}

      {tab === "pips" && <><div className="tool-grid">
        <Field label="Pip / tick size"><select className="tool-select" value={["0.0001", "0.01", "1", "0.1"].includes(f.pipSize) ? f.pipSize : "custom"} onChange={(e) => e.target.value !== "custom" && set("pipSize")(e.target.value)}>
          <option value="0.0001">0.0001 (most forex pairs)</option><option value="0.01">0.01 (JPY pairs)</option><option value="1">1 (crypto, 1 point)</option><option value="0.1">0.1</option><option value="custom">Custom…</option></select></Field>
        <NumField label="Custom pip size" value={f.pipSize} onChange={set("pipSize")}/><NumField label="Units" value={f.units} onChange={set("units")}/>
        <NumField label="Entry" value={f.entry} onChange={set("entry")} suffix={unit}/><NumField label="Stop-loss" value={f.stop} onChange={set("stop")} suffix={unit}/><NumField label="Take-profit" value={f.target} onChange={set("target")} suffix={unit}/>
      </div>
      {pips.valid && <div className="tool-results">
        <Stat label="Value per pip" value={fmt(pips.perPip, 4)} sub="In the quote currency of the pair"/>
        <Stat label="Stop distance" value={ok(pips.stopPips) ? `${fmt(pips.stopPips, 1)} pips` : "—"} sub={ok(pips.stopPips) ? `≈ ${fmt(pips.stopPips * pips.perPip)} risk` : undefined}/>
        <Stat label="Target distance" value={ok(pips.targetPips) ? `${fmt(pips.targetPips, 1)} pips` : "—"} sub={ok(pips.targetPips) ? `≈ ${fmt(pips.targetPips * pips.perPip)} reward` : undefined}/>
      </div>}</>}

      {tab === "pivot" && <><div className="tool-grid">
        <NumField label="Period high" value={f.high} onChange={set("high")}/><NumField label="Period low" value={f.low} onChange={set("low")}/><NumField label="Period close" value={f.close} onChange={set("close")}/>
      </div>
      {pivots.valid ? <div className="tool-table-wrap" style={{ marginTop: 18 }}><table className="tool-table"><thead><tr><th>Level</th><th>Price</th><th>Meaning</th></tr></thead><tbody>
        {([["R3", pivots.r3, "Strong resistance"], ["R2", pivots.r2, "Resistance"], ["R1", pivots.r1, "First resistance"], ["Pivot", pivots.p, "Balance point of the period"], ["S1", pivots.s1, "First support"], ["S2", pivots.s2, "Support"], ["S3", pivots.s3, "Strong support"]] as const).map(([n, v, m]) => <tr key={n}><td><b>{n}</b></td><td className={n.startsWith("R") ? "tool-neg" : n.startsWith("S") ? "tool-pos" : ""}>{fmt(v, 5)}</td><td>{m}</td></tr>)}
      </tbody></table></div> : <Flag tone="info">Enter the previous period's high, low and close (high must be at least the low), or use the live 24h range.</Flag>}</>}
    </Panel>
  </Shell>;
}

/* ================================== RISK PLANNER ================================== */
export const RISK_DEFAULTS = { balance: "10000", riskPct: "1", dailyLossPct: "3", weeklyLossPct: "6", winRate: "45", rr: "2", tradesPerDay: "3", maxDdPct: "20" };
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function RiskPlanner({ selectedCurrency, onAsk, onNavigate }: Props) {
  const [p, setP] = useStored("twai.riskplan.v1", RISK_DEFAULTS);
  const set = (k: keyof typeof RISK_DEFAULTS) => (v: string) => setP((x) => ({ ...x, [k]: v }));
  const bal = num(p.balance), risk = num(p.riskPct) / 100, daily = num(p.dailyLossPct) / 100, weekly = num(p.weeklyLossPct) / 100, win = num(p.winRate) / 100, rr = num(p.rr), tpd = num(p.tradesPerDay), ddLim = num(p.maxDdPct) / 100;
  const valid = [bal, risk, win, rr].every(ok) && bal > 0 && risk > 0 && risk < 1 && win > 0 && win < 1 && rr > 0;

  const model = useMemo(() => {
    if (!valid) return null;
    const riskAmt = bal * risk, expR = win * rr - (1 - win), be = 1 / (1 + rr);
    const N = 200, S = 1000, rand = rng(20260101);
    const paths = new Float32Array(S * (N + 1)); let hitLim = 0, hit50 = 0, profit = 0;
    for (let s = 0; s < S; s++) {
      let b = 1, peak = 1, maxDd = 0; paths[s * (N + 1)] = 1;
      for (let i = 1; i <= N; i++) { b *= rand() < win ? 1 + risk * rr : 1 - risk; if (b > peak) peak = b; const dd = 1 - b / peak; if (dd > maxDd) maxDd = dd; paths[s * (N + 1) + i] = b; }
      if (maxDd >= (ok(ddLim) ? ddLim : 0.2)) hitLim++; if (maxDd >= 0.5) hit50++; if (b > 1) profit++;
    }
    const bands: { p5: number[]; p50: number[]; p95: number[] } = { p5: [], p50: [], p95: [] };
    const col = new Float32Array(S);
    for (let i = 0; i <= N; i++) { for (let s = 0; s < S; s++) col[s] = paths[s * (N + 1) + i]; const sorted = Array.from(col).sort((a, b) => a - b); bands.p5.push(sorted[Math.floor(S * 0.05)]); bands.p50.push(sorted[Math.floor(S * 0.5)]); bands.p95.push(sorted[Math.floor(S * 0.95)]); }
    const streaks = [1, 3, 5, 8, 10, 15].map((n) => { const b = Math.pow(1 - risk, n), dd = 1 - b; return { n, balance: bal * b, dd, recover: dd / b, prob: Math.pow(1 - win, n) }; });
    return { riskAmt, expR, be, bands, hitLim: hitLim / S, hit50: hit50 / S, profit: profit / S, streaks, N, dailyCap: bal * daily, lossesToDaily: Math.floor(daily / risk), lossesToWeekly: Math.floor(weekly / risk), monthExp: ok(tpd) ? expR * tpd * 22 * riskAmt : NaN, finalMedian: bands.p50[N] * bal };
  }, [valid, bal, risk, win, rr, tpd, daily, weekly, ddLim]);

  const chart = useMemo(() => {
    if (!model) return null;
    const W = 700, H = 210, pad = 8, all = [...model.bands.p5, ...model.bands.p95], lo = Math.min(...all, 1), hi = Math.max(...all, 1);
    const x = (i: number) => pad + (i / model.N) * (W - pad * 2), y = (v: number) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - pad * 2);
    const line = (a: number[]) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
    const area = `${line(model.bands.p95)} ${model.bands.p5.map((v, i) => `L${x(model.N - i).toFixed(1)} ${y(model.bands.p5[model.N - i]).toFixed(1)}`).join(" ")} Z`;
    return { W, H, area, p50: line(model.bands.p50), p5: line(model.bands.p5), p95: line(model.bands.p95), base: y(1), lo, hi };
  }, [model]);

  const ask = () => model && onAsk(`Review my trading risk plan (research only, not financial advice).\nBalance ${p.balance} ${selectedCurrency}; risk ${p.riskPct}% per trade; daily loss limit ${p.dailyLossPct}%; weekly ${p.weeklyLossPct}%; win rate ${p.winRate}%; average R:R 1:${p.rr}; ${p.tradesPerDay} trades/day.\nExpectancy ${model.expR.toFixed(2)}R per trade; ${(model.hitLim * 100).toFixed(0)}% of 200-trade simulations hit a ${p.maxDdPct}% drawdown.\nWhat should I change, and what are the biggest risks in this plan?`);

  return <Shell className="analysis-suite" title="Risk" accent="Planner" subtitle="Turn your risk rules into hard numbers, then stress-test them with 1,000 simulated runs of 200 trades. Your plan is saved in this browser."
    actions={<><button type="button" className="finance-outline-button" onClick={() => setP(RISK_DEFAULTS)}>Reset</button><button type="button" className="finance-outline-button" onClick={ask} disabled={!model}><Sparkles size={14}/> AI review</button></>}>
    <div className="news-layout">
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <Panel kicker="YOUR RULES" title="Risk plan inputs">
          <div className="tool-grid">
            <NumField label="Account balance" value={p.balance} onChange={set("balance")} suffix={selectedCurrency}/>
            <NumField label="Risk per trade" value={p.riskPct} onChange={set("riskPct")} suffix="%"/>
            <NumField label="Daily loss limit" value={p.dailyLossPct} onChange={set("dailyLossPct")} suffix="%"/>
            <NumField label="Weekly loss limit" value={p.weeklyLossPct} onChange={set("weeklyLossPct")} suffix="%"/>
            <NumField label="Expected win rate" value={p.winRate} onChange={set("winRate")} suffix="%" hint="Use your real journal stats"/>
            <NumField label="Average reward : risk" value={p.rr} onChange={set("rr")} suffix="R"/>
            <NumField label="Trades per day" value={p.tradesPerDay} onChange={set("tradesPerDay")}/>
            <NumField label="Drawdown alarm" value={p.maxDdPct} onChange={set("maxDdPct")} suffix="%" hint="Used for the simulation"/>
          </div>
          {!valid && <div className="tool-flags"><Flag tone="info">Enter a balance, a risk % between 0 and 100, a win rate between 0 and 100, and a reward:risk above 0.</Flag></div>}
        </Panel>
        {model && <><Panel kicker="LIMITS" title="What your rules mean in money">
          <div className="tool-results" style={{ marginTop: 0 }}>
            <Stat label="Risk per trade" value={money(model.riskAmt)} sub={`${p.riskPct}% of balance`}/>
            <Stat label="Daily loss cap" value={money(model.dailyCap)} sub={`Stops after ${model.lossesToDaily} full losses`}/>
            <Stat label="Weekly loss cap" value={money(bal * weekly)} sub={`≈ ${model.lossesToWeekly} full losses`}/>
            <Stat label="Expectancy" value={`${model.expR >= 0 ? "+" : ""}${model.expR.toFixed(2)}R`} sub={`${money(model.expR * model.riskAmt)} per trade`} tone={model.expR > 0 ? "good" : "bad"}/>
            <Stat label="Break-even win rate" value={`${fmt(model.be * 100, 1)}%`} sub={`You assume ${p.winRate}%`}/>
            <Stat label="Expected per month" value={ok(model.monthExp) ? money(model.monthExp) : "—"} sub="22 trading days, if your edge holds" tone={model.monthExp > 0 ? "good" : model.monthExp < 0 ? "bad" : undefined}/>
          </div>
          <div className="tool-flags">
            {risk > 0.05 && <Flag tone="bad">Risking over 5% per trade can wipe out an account within a few losses.</Flag>}
            {risk > 0.02 && risk <= 0.05 && <Flag tone="warn">Risk above 2% per trade is aggressive. Consider 0.5–1% until you have a proven edge.</Flag>}
            {daily < risk * 2 && <Flag tone="warn">Your daily loss limit allows fewer than 2 full losses, so one normal losing trade could stop your day.</Flag>}
            {ok(tpd) && tpd * risk > daily && <Flag tone="warn">{tpd} trades at {p.riskPct}% risk could exceed your daily limit if they all lose.</Flag>}
            {model.expR <= 0 && <Flag tone="bad">Expectancy is zero or negative: with these numbers, you lose money over time even with perfect discipline.</Flag>}
            {model.expR > 0 && win < model.be + 0.05 && <Flag tone="warn">Your win rate is only {fmt((win - model.be) * 100, 1)} points above break-even. Fees and slippage could erase the edge.</Flag>}
            {model.expR > 0 && risk <= 0.02 && daily >= risk * 2 && <Flag tone="good">Rules look consistent: modest risk, a sensible daily cap and a positive expectancy.</Flag>}
          </div>
        </Panel>
        <Panel kicker="STRESS TEST" title="1,000 simulated runs of 200 trades" meta="Compounding, random win/loss order">
          <div className="tool-results" style={{ marginTop: 0 }}>
            <Stat label={`Hit a ${p.maxDdPct}% drawdown`} value={`${fmt(model.hitLim * 100, 0)}%`} sub="of runs" tone={model.hitLim > 0.3 ? "bad" : model.hitLim > 0.1 ? "warn" : "good"}/>
            <Stat label="Hit a 50% drawdown" value={`${fmt(model.hit50 * 100, 1)}%`} sub="Account-threatening" tone={model.hit50 > 0.05 ? "bad" : undefined}/>
            <Stat label="Profitable after 200 trades" value={`${fmt(model.profit * 100, 0)}%`} sub="of runs" tone={model.profit > 0.7 ? "good" : model.profit < 0.5 ? "bad" : "warn"}/>
            <Stat label="Median final balance" value={money(model.finalMedian)} sub="Middle outcome" tone={model.finalMedian > bal ? "good" : model.finalMedian < bal ? "bad" : undefined}/>
          </div>
          {chart && <><svg className="tool-chart" viewBox={`0 0 ${chart.W} ${chart.H}`} preserveAspectRatio="none" role="img" aria-label="Simulated equity range" style={{ height: 210, marginTop: 16 }}>
            <path d={chart.area} fill="var(--finance-accent)" opacity=".1"/>
            <line x1="8" x2={chart.W - 8} y1={chart.base} y2={chart.base} stroke="var(--finance-border)" strokeDasharray="4 4"/>
            <path d={chart.p95} fill="none" stroke="#42ad98" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/><path d={chart.p5} fill="none" stroke="#d47c80" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/><path d={chart.p50} fill="none" stroke="var(--finance-accent)" strokeWidth="2.4" vectorEffect="non-scaling-stroke"/>
          </svg><div className="tool-legend"><span><i style={{ background: "#42ad98" }}/>Best 5%</span><span><i style={{ background: "var(--finance-accent)" }}/>Median</span><span><i style={{ background: "#d47c80" }}/>Worst 5%</span><span>Dashed line = starting balance</span></div></>}
          <p className="finance-side-helper" style={{ marginTop: 10 }}>A simulation shows how luck alone can move results, not what will happen. Real markets have fees, slippage and changing win rates.</p>
        </Panel></>}
      </div>
      <aside className="news-side">
        {model && <Panel kicker="LOSING STREAKS" title="Drawdown after N losses in a row">
          <div className="tool-table-wrap"><table className="tool-table"><thead><tr><th>Losses</th><th>Balance</th><th>Down</th><th>Needed to recover</th></tr></thead><tbody>
            {model.streaks.map((s) => <tr key={s.n}><td><b>{s.n}</b></td><td>{money(s.balance)}</td><td className="tool-neg">-{fmt(s.dd * 100, 1)}%</td><td>+{fmt(s.recover * 100, 1)}%</td></tr>)}
          </tbody></table></div>
          <p className="finance-side-helper" style={{ marginTop: 10 }}>Chance of {model.streaks[3].n} losses in a row at your win rate: about {fmt(model.streaks[3].prob * 100, 1)}% per attempt, which happens to every trader eventually.</p>
        </Panel>}
        <Panel kicker="NEXT STEP" title="Apply your plan">
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Calculators")}>Size a trade with these rules</button>
          <button type="button" className="finance-side-action" onClick={() => onNavigate("Pre-Trade Checklist")}>Run the pre-trade checklist</button>
        </Panel>
      </aside>
    </div>
  </Shell>;
}
