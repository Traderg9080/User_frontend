"use client";

import { useEffect, useState } from "react";
import { ChartNoAxesCombined, Clock3, Info } from "lucide-react";
import { useLiveMarkets } from "@/lib/use-live-fx";
import { TradeSignalGenerator } from "./trade-signal-generator";

type Props = { selectedCurrency: string };
type StoredChartContext = {
  symbolId?: string;
  chartContext?: string;
  chartContextLabel?: string;
  savedAt?: string;
};

const EMPTY_CONTEXT: StoredChartContext = {
  chartContext: "",
  chartContextLabel: "No recent Chart & Strategy AI snapshot. Open that chart page first or attach a screenshot below.",
};

export function SignalAnalysisPage({ selectedCurrency }: Props) {
  const { ticker, updatedAt, loaded } = useLiveMarkets(selectedCurrency, true);
  const [snapshot, setSnapshot] = useState<StoredChartContext>(EMPTY_CONTEXT);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("twai-latest-signal-chart-context");
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredChartContext;
      if (parsed && typeof parsed.chartContext === "string" && parsed.chartContext.length > 0) {
        setSnapshot({
          symbolId: typeof parsed.symbolId === "string" ? parsed.symbolId : undefined,
          chartContext: parsed.chartContext.slice(0, 3600),
          chartContextLabel: typeof parsed.chartContextLabel === "string" ? parsed.chartContextLabel : "Saved chart snapshot",
          savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : undefined,
        });
      }
    } catch {
      setSnapshot(EMPTY_CONTEXT);
    }
  }, []);

  const liveState = ticker.length === 0
    ? loaded ? "Market symbols unavailable" : "Connecting market feed"
    : ticker.some((item) => item.freshness === "FRESH") ? "Live prices available" : "Market prices delayed";

  const savedAtLabel = snapshot.savedAt && Number.isFinite(new Date(snapshot.savedAt).getTime())
    ? new Date(snapshot.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <section className="signal-analysis-page" data-dashboard-page="AI Signal Analysis">
      <header className="signal-analysis-page-heading">
        <div>
          <span className="signal-analysis-page-eyebrow"><ChartNoAxesCombined size={13}/> TRADER BRIDGE · ANALYSIS</span>
          <h2>AI Signal Analysis</h2>
          <p>Generate and review trade analysis here. Results stay on this page and are never added to an AI chat.</p>
        </div>
        <div className="signal-analysis-live-state"><i/> {liveState}{updatedAt ? ` · Updated ${updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}</div>
      </header>
      <div className="signal-analysis-context-note">
        <Info size={15}/>
        <span>{snapshot.chartContext ? `Chart context connected: ${snapshot.chartContextLabel}` : snapshot.chartContextLabel}</span>
        {savedAtLabel && <small><Clock3 size={12}/> Saved {savedAtLabel}</small>}
      </div>
      <TradeSignalGenerator
        items={ticker}
        selectedCurrency={selectedCurrency}
        initialSymbolId={snapshot.symbolId}
        chartContext={snapshot.chartContext ?? ""}
        chartContextLabel={snapshot.chartContextLabel ?? EMPTY_CONTEXT.chartContextLabel}
        presentation="page"
      />
    </section>
  );
}
