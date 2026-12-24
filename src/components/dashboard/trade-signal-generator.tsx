"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Copy, FileImage, LoaderCircle, Sparkles, X } from "lucide-react";
import { formatNumber, type TickerItem } from "@/lib/fx";
import { askTraderWorld, imageAsDataUrl, type AssistantResult, type SignalSetupInput } from "@/services/assistant";
import "./trade-signal-generator.css";

type Props = {
  items: TickerItem[];
  selectedCurrency: string;
  initialSymbolId?: string;
  chartContext?: string;
  chartContextLabel?: string;
  presentation?: "page" | "embedded";
};
type TradeCall = "BUY" | "SELL" | "WAIT";
type DataQuality = "LIVE_VERIFIED" | "DELAYED" | "UNAVAILABLE";
type Confidence = "LOW" | "MEDIUM" | "HIGH";
type SetupStatus = "FORMING" | "CONFIRMED" | "INVALIDATED";
type SignalResult = {
  tradeCall: TradeCall;
  marketBias: string;
  entryZone: string;
  stopLoss: string;
  takeProfit1: string;
  takeProfit2: string;
  takeProfit3: string;
  marketStructure: { trend: string; liquidity: string; bosChoch: string; orderBlock: string; fairValueGap: string };
  riskManagement: { riskReward: string; invalidation: string };
  confirmation: string[];
  explanation: string;
  dataQuality: DataQuality;
  setupConfidence: Confidence;
  setupStatus: SetupStatus;
  dataNotes: string;
};

const STRATEGIES = ["Trend", "Breakout", "Pullback", "Scalping", "SMC", "ICT", "Price Action", "Supply & Demand"];
const TIMEFRAMES = ["1m", "5m", "15m", "30m", "1H", "4H", "1D", "1W"];
const SESSIONS = ["Any", "Asian", "London", "New York"];
const NOT_CONFIRMED = "Not confirmed";

function cleanText(value: unknown, fallback = "Not confirmed"): string {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 900) : fallback;
}
function enumValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  const normal = typeof value === "string" ? value.trim().toUpperCase().replace(/[ -]+/g, "_") : "";
  return (allowed as readonly string[]).includes(normal) ? normal as T : fallback;
}
function parseSignal(answer: string): SignalResult | null {
  const jsonText = answer.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) return null;
  try {
    const raw = JSON.parse(jsonText) as Record<string, any>;
    const structure = raw.marketStructure && typeof raw.marketStructure === "object" ? raw.marketStructure : {};
    const risk = raw.riskManagement && typeof raw.riskManagement === "object" ? raw.riskManagement : {};
    const requestedTradeCall = enumValue(raw.tradeCall, ["BUY", "SELL", "WAIT"] as const, "WAIT");
    const dataQuality = enumValue(raw.dataQuality, ["LIVE_VERIFIED", "DELAYED", "UNAVAILABLE"] as const, "UNAVAILABLE");
    const entryZone = cleanText(raw.entryZone, NOT_CONFIRMED);
    const stopLoss = cleanText(raw.stopLoss, "Not established");
    const takeProfit1 = cleanText(raw.takeProfit1, "Not established");
    const hasRequiredLevels = [entryZone, stopLoss, takeProfit1].every((value) =>
      !["not confirmed", "not established", "n/a", "—", "-"] .includes(value.trim().toLowerCase())
    );
    // Fail closed: a BUY/SELL is not rendered as actionable unless the response
    // explicitly reports verified data and includes an entry, stop and first target.
    const tradeCall: TradeCall = requestedTradeCall !== "WAIT" && dataQuality === "LIVE_VERIFIED" && hasRequiredLevels
      ? requestedTradeCall
      : "WAIT";
    const guardNote = requestedTradeCall !== "WAIT" && tradeCall === "WAIT"
      ? " The proposed direction was downgraded to WAIT because verified live data or complete entry/stop/target levels were not supplied."
      : "";
    return {
      tradeCall,
      marketBias: cleanText(raw.marketBias, "NEUTRAL"),
      entryZone,
      stopLoss,
      takeProfit1,
      takeProfit2: cleanText(raw.takeProfit2, "Not established"),
      takeProfit3: cleanText(raw.takeProfit3, "Not established"),
      marketStructure: {
        trend: cleanText(structure.trend), liquidity: cleanText(structure.liquidity),
        bosChoch: cleanText(structure.bosChoch), orderBlock: cleanText(structure.orderBlock),
        fairValueGap: cleanText(structure.fairValueGap)
      },
      riskManagement: { riskReward: cleanText(risk.riskReward, "N/A"), invalidation: cleanText(risk.invalidation) },
      confirmation: Array.isArray(raw.confirmation) ? raw.confirmation.filter((v: unknown) => typeof v === "string").slice(0, 8).map((v: string) => v.slice(0, 300)) : [],
      explanation: cleanText(raw.explanation, "The AI did not provide an explanation."),
      dataQuality,
      setupConfidence: enumValue(raw.setupConfidence, ["LOW", "MEDIUM", "HIGH"] as const, "LOW"),
      setupStatus: enumValue(raw.setupStatus, ["FORMING", "CONFIRMED", "INVALIDATED"] as const, "FORMING"),
      dataNotes: `${cleanText(raw.dataNotes, "Check the source data before relying on this analysis.")}${guardNote}`
    };
  } catch { return null; }
}

function fallbackSignal(raw: string, dataQuality: DataQuality): SignalResult {
  return {
    tradeCall: "WAIT", marketBias: "NEUTRAL", entryZone: NOT_CONFIRMED, stopLoss: "Not established",
    takeProfit1: "Not established", takeProfit2: "Not established", takeProfit3: "Not established",
    marketStructure: { trend: "Not verified", liquidity: "Not verified", bosChoch: "Not verified", orderBlock: "Not verified", fairValueGap: "Not verified" },
    riskManagement: { riskReward: "N/A", invalidation: "Wait for a verifiable structure break." }, confirmation: ["The AI response could not be read as a structured signal.", "Do not treat this output as an entry instruction."],
    explanation: raw.slice(0, 5000), dataQuality, setupConfidence: "LOW", setupStatus: "FORMING",
    dataNotes: "Structured output was unavailable. A safe WAIT state is shown; no entry, stop or target has been inferred."
  };
}

const qualityLabel: Record<DataQuality, string> = { LIVE_VERIFIED: "Live verified", DELAYED: "Delayed", UNAVAILABLE: "Unavailable" };
const confidenceLabel: Record<Confidence, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };
const statusLabel: Record<SetupStatus, string> = { FORMING: "Forming", CONFIRMED: "Confirmed", INVALIDATED: "Invalidated" };

export function TradeSignalGenerator({ items, selectedCurrency, initialSymbolId, chartContext = "", chartContextLabel = "", presentation = "embedded" }: Props) {
  const [symbolId, setSymbolId] = useState(initialSymbolId ?? "");
  const initialSymbolApplied = useRef(false);
  const [strategy, setStrategy] = useState("SMC");
  const [timeframe, setTimeframe] = useState("15m");
  const [session, setSession] = useState("Any");
  const [chartFile, setChartFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [signal, setSignal] = useState<SignalResult | null>(null);
  const [meta, setMeta] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!items.length) return;
    if (!initialSymbolApplied.current) {
      initialSymbolApplied.current = true;
      const snapshotInstrument = initialSymbolId ? items.find((item) => item.id === initialSymbolId) : undefined;
      if (snapshotInstrument) {
        setSymbolId(snapshotInstrument.id);
        return;
      }
    }
    if (symbolId && items.some((item) => item.id === symbolId)) return;
    const preferred = items.find((item) => /XAU\s*\/?\s*USD|XAUUSD/i.test(item.symbol))
      ?? items.find((item) => /EUR\s*\/?\s*USD|EURUSD/i.test(item.symbol))
      ?? items[0];
    if (preferred) setSymbolId(preferred.id);
  }, [items, symbolId, initialSymbolId]);

  const selected = useMemo(() => items.find((item) => item.id === symbolId) ?? null, [items, symbolId]);
  const chartContextMatchesSelection = Boolean(chartContext.trim() && initialSymbolId && selected?.id === initialSymbolId);
  const priceText = selected?.lastPrice == null ? "Price unavailable" : `${formatNumber(selected.lastPrice)} ${selected.priceUnit}`;

  async function generate() {
    if (!selected) { setError("Select a market symbol before generating an analysis."); return; }
    setLoading(true); setError(""); setSignal(null); setMeta("");
    try {
      const image = chartFile ? await imageAsDataUrl(chartFile) : null;
      const prompt = `Analyse ${selected.symbol} (${selected.name}) · ${strategy} · ${timeframe} · ${session} session.`;
      const context = [
        `Display currency ${selectedCurrency}. Unverified UI quote ${priceText} (${selected.freshness}).`,
        chartContextMatchesSelection ? `Supplemental snapshot (${chartContextLabel||"same instrument"}, interval may differ): ${chartContext.slice(0,900)}` : ""
      ].filter(Boolean).join("\n");
      const result: AssistantResult = await askTraderWorld(
        [{ role: "user", text: prompt }], image, context, "signal",
        { instrumentId: selected.id, timeframe: timeframe as SignalSetupInput["timeframe"], strategy: strategy as SignalSetupInput["strategy"], session: session as SignalSetupInput["session"] }
      );
      const parsed = parseSignal(result.answer);
      setSignal(parsed ?? fallbackSignal(result.answer, "UNAVAILABLE"));
      setMeta(result.meta);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to generate the trade analysis. Please try again.");
    } finally { setLoading(false); }
  }

  async function copySignal() {
    if (!signal) return;
    const text = [
      `Trader Bridge AI Trade Signal — ${selected?.symbol ?? "Selected market"}`,
      `Trade Call: ${signal.tradeCall}`, `Market Bias: ${signal.marketBias}`,
      `Setup: ${strategy} · ${timeframe} · ${session}`,
      `Entry: ${signal.entryZone}`, `Stop loss: ${signal.stopLoss}`,
      `TP1: ${signal.takeProfit1}`, `TP2: ${signal.takeProfit2}`, `TP3: ${signal.takeProfit3}`,
      `Trend: ${signal.marketStructure.trend}`, `Liquidity: ${signal.marketStructure.liquidity}`,
      `BOS/CHoCH: ${signal.marketStructure.bosChoch}`, `Order Block: ${signal.marketStructure.orderBlock}`,
      `FVG: ${signal.marketStructure.fairValueGap}`, `Risk/Reward: ${signal.riskManagement.riskReward}`,
      `Invalidation: ${signal.riskManagement.invalidation}`, `Confirmation: ${signal.confirmation.join("; ")}`,
      `Explanation: ${signal.explanation}`, `Data quality: ${qualityLabel[signal.dataQuality]}`,
      `Setup confidence: ${confidenceLabel[signal.setupConfidence]}`, `Setup status: ${statusLabel[signal.setupStatus]}`,
      `Data notes: ${signal.dataNotes}`, "Educational research only. Signals are not guaranteed; verify live prices before trading."
    ].join("\n");
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setError("Clipboard access is unavailable in this browser."); }
  }

  return <section className={`trade-signal-generator ${presentation === "page" ? "trade-signal-page" : ""}`.trim()}>
    <div className="trade-signal-heading">
      <div><span className="trade-signal-eyebrow"><Sparkles size={13}/> TRADER BRIDGE · AI SIGNAL GENERATOR</span><h2>Generate your market signal</h2><p>Choose a market setup. The server fetches candles for your selected symbol and timeframe before AI analysis; no extra risk settings or indicator configuration.</p></div>
      <span className="trade-signal-ready"><i/> {loading ? "Analysing" : "Ready"}</span>
    </div>

    <div className="trade-signal-form">
      <label className="trade-signal-field"><span>1. Select symbol</span><select value={symbolId} onChange={(event) => { setSymbolId(event.target.value); setSignal(null); }} disabled={!items.length}><option value="">{items.length ? "Select a market…" : "Loading market symbols…"}</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.symbol})</option>)}</select></label>
      <label className="trade-signal-field"><span>2. Select strategy</span><select value={strategy} onChange={(event) => { setStrategy(event.target.value); setSignal(null); }}>{STRATEGIES.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="trade-signal-field"><span>3. Select timeframe</span><select value={timeframe} onChange={(event) => { setTimeframe(event.target.value); setSignal(null); }}>{TIMEFRAMES.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="trade-signal-field"><span>4. Trading session <small>(optional)</small></span><select value={session} onChange={(event) => { setSession(event.target.value); setSignal(null); }}>{SESSIONS.map((value) => <option key={value}>{value === "Any" ? "Any session" : value}</option>)}</select></label>
    </div>

    <div className="trade-signal-summary"><div><small>YOUR SELECTED SETUP</small><strong>{selected?.symbol ?? "Select a symbol"}</strong></div><div><small>STRATEGY</small><strong>{strategy}</strong></div><div><small>TIMEFRAME</small><strong>{timeframe}</strong></div><div><small>SESSION</small><strong>{session}</strong></div><div className="trade-signal-quote"><small>REFERENCE QUOTE</small><strong>{priceText}</strong><em>{selected?.freshness === "FRESH" ? "Fresh quote" : selected?.freshness === "STALE" ? "Delayed quote" : "No quote"}</em></div></div>

    <div className="trade-signal-controls">
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file && file.size > 8 * 1024 * 1024) { setError("Chart image must be 8 MB or smaller."); return; } setChartFile(file); setSignal(null); setError(""); }}/>
      <button type="button" className="trade-signal-attach" onClick={() => fileRef.current?.click()}><FileImage size={15}/>{chartFile ? "Change chart image" : "Attach chart (optional)"}</button>
      {chartFile && <span className="trade-signal-file">{chartFile.name}<button type="button" aria-label="Remove chart image" onClick={() => { setChartFile(null); if (fileRef.current) fileRef.current.value = ""; }}><X size={13}/></button></span>}
      <button type="button" className="trade-signal-generate" onClick={() => void generate()} disabled={loading || !selected}><span>{loading ? <LoaderCircle size={16} className="trade-signal-spin"/> : <Sparkles size={16}/>}</span>{loading ? "Generating analysis…" : "Generate my analysis"}<ArrowRight size={16}/></button>
    </div>
    {error && <p className="trade-signal-error" role="alert">{error}</p>}
    <p className="trade-signal-disclaimer">Educational research only. Signals are not guaranteed; verify live prices before trading.</p>

    {signal && <div className="trade-signal-result">
      <div className="trade-signal-result-top"><div><span className="trade-signal-eyebrow">AI MARKET ANALYSIS · {selected?.symbol}</span><h3>{selected?.name ?? selected?.symbol} — {strategy} Analysis</h3><p>{timeframe} timeframe · {session === "Any" ? "Any session" : `${session} session`}</p></div><button type="button" className="trade-signal-copy" onClick={() => void copySignal()}><Copy size={14}/>{copied ? "Copied" : "Copy analysis"}</button></div>
      <div className={`trade-signal-call is-${signal.tradeCall.toLowerCase()}`}><div><small>1. TRADE CALL</small><strong>{signal.tradeCall === "WAIT" ? "NO TRADE · WAIT" : signal.tradeCall}</strong></div><span>2. MARKET BIAS · {signal.marketBias}</span></div>
      <div className="trade-signal-metrics"><div><small>DATA QUALITY</small><strong>{qualityLabel[signal.dataQuality]}</strong></div><div><small>SETUP CONFIDENCE</small><strong>{confidenceLabel[signal.setupConfidence]}</strong><em>Evidence quality, not win probability</em></div><div><small>SETUP STATUS</small><strong>{statusLabel[signal.setupStatus]}</strong></div></div>
      <p className="trade-signal-quality-note">The server fetches candle history for your selected symbol and timeframe. Quote freshness is shown separately; only matched, fresh candle evidence can support a confirmed setup.</p>
      <div className="trade-signal-section"><h4>3. Entry setup</h4><div className="trade-signal-levels"><div><small>Entry zone</small><strong>{signal.entryZone}</strong></div><div><small>Stop loss</small><strong>{signal.stopLoss}</strong></div><div><small>Take profit 1</small><strong>{signal.takeProfit1}</strong></div><div><small>Take profit 2</small><strong>{signal.takeProfit2}</strong></div><div><small>Take profit 3</small><strong>{signal.takeProfit3}</strong></div></div></div>
      <div className="trade-signal-section"><h4>4. Market structure</h4><div className="trade-signal-structure"><div><small>Trend</small><strong>{signal.marketStructure.trend}</strong></div><div><small>Liquidity</small><strong>{signal.marketStructure.liquidity}</strong></div><div><small>BOS / CHoCH</small><strong>{signal.marketStructure.bosChoch}</strong></div><div><small>Order block</small><strong>{signal.marketStructure.orderBlock}</strong></div><div><small>Fair value gap</small><strong>{signal.marketStructure.fairValueGap}</strong></div></div></div>
      <div className="trade-signal-section"><h4>5. Risk management</h4><div className="trade-signal-structure"><div><small>Risk / Reward</small><strong>{signal.riskManagement.riskReward}</strong></div><div><small>Invalidation</small><strong>{signal.riskManagement.invalidation}</strong></div></div></div>
      <div className="trade-signal-section"><h4>6. Confirmation</h4>{signal.confirmation.length ? <ul>{signal.confirmation.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>No confirmation conditions were returned.</p>}</div>
      <div className="trade-signal-section"><h4>7. AI explanation</h4><p>{signal.explanation}</p><p className="trade-signal-data-notes">{signal.dataNotes}</p></div>
      {meta && <p className="trade-signal-meta">{meta}</p>}
      <div className="trade-signal-result-foot"><Check size={14}/> AI confidence is not the probability of winning a trade. Confirm with current market data and your own risk plan.</div>
    </div>}
  </section>;
}
