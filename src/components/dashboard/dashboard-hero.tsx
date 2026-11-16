"use client";

import { ArrowRight, ArrowUpRight, ChartNoAxesCombined, LibraryBig, ScanLine, Sparkles } from "lucide-react";

/** Decorative market-structure illustration; it is not a market feed or a trading signal. */
const closeValues = [57,61,59,64,70,67,74,72,78,76,82,77,80,85,82,89,87,93,90,96,92,100,98,104,103,109,104,112,110,117,115,121,116,120,125,122,130,128,134,132,139,135];
const candlesticks = closeValues.map((close, index) => {
  const open = index === 0 ? 54 : closeValues[index - 1];
  const high = Math.max(open, close) + 2 + (index * 3) % 7;
  const low = Math.min(open, close) - 2 - (index * 5) % 6;
  return { x: index * 17 + 20, open, close, high, low };
});
const y = (price: number) => 314 - price * 1.65;
const path = candlesticks.map((candle, i) => `${i ? "L" : "M"}${candle.x},${y(candle.close).toFixed(1)}`).join(" ");

export function DashboardHero({ onNavigate }: { onNavigate: (page: string) => void }) {
  return (
    <section className="dashboard-hero" aria-labelledby="dashboard-hero-title">
      <div className="dashboard-hero-glow" aria-hidden="true" />
      <div className="dashboard-hero-copy">
        <div className="dashboard-hero-eyebrow"><span className="dashboard-live-pulse" /> YOUR TRADING WORKSPACE <span className="dashboard-eyebrow-slash">/</span> OVERVIEW</div>
        <h1 id="dashboard-hero-title">A clearer view of <em>the market.</em></h1>
        <p>Everything you need to research a market, explore your tools, and plan your next move — in one calm workspace.</p>
        <div className="dashboard-hero-actions">
          <button type="button" className="dashboard-hero-primary" onClick={() => onNavigate("AI assistant")}><Sparkles size={17} /> Ask Trader World AI <ArrowRight size={16} /></button>
          <button type="button" className="dashboard-hero-secondary" onClick={() => onNavigate("Tool library")}><LibraryBig size={17} /> Explore tools <ArrowUpRight size={15} /></button>
        </div>
        <span className="dashboard-hero-note"><ScanLine size={13} /> Chart background is illustrative, not live market data</span>
      </div>
      <div className="dashboard-hero-art" aria-hidden="true">
        <div className="dashboard-chart-grid" />
        <svg className="dashboard-hero-chart" viewBox="0 0 760 330" preserveAspectRatio="xMidYMid meet" role="presentation">
          <defs>
            <linearGradient id="dashChartArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a3ded0" stopOpacity=".21"/><stop offset="1" stopColor="#a3ded0" stopOpacity="0"/></linearGradient>
            <linearGradient id="dashChartLine" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#5e7d93" stopOpacity=".08"/><stop offset=".55" stopColor="#91c7cc" stopOpacity=".57"/><stop offset="1" stopColor="#b2e2d4" stopOpacity=".9"/></linearGradient>
          </defs>
          <g className="dashboard-chart-guides">{Array.from({length: 7}, (_,i) => <line key={`h${i}`} x1="0" x2="760" y1={44 + i*43} y2={44 + i*43}/>)}</g>
          <path d={`${path} L${candlesticks[candlesticks.length - 1].x},330 L${candlesticks[0].x},330 Z`} fill="url(#dashChartArea)" />
          <g className="dashboard-hero-candles">{candlesticks.map((c, index) => {
            const up = c.close >= c.open;
            const top = y(Math.max(c.open,c.close));
            return <g key={index} className={up ? "up" : "down"}>
              <line x1={c.x} x2={c.x} y1={y(c.high)} y2={y(c.low)}/>
              <rect x={c.x - 4} y={top} width={8} height={Math.max(2,Math.abs(y(c.close)-y(c.open)))} rx="1"/>
            </g>;
          })}</g>
          <path d={path} className="dashboard-hero-price-line" stroke="url(#dashChartLine)" />
          <path className="dashboard-chart-marker" d="M420 90 H720 M485 152 H735" />
        </svg>
        <div className="dashboard-chart-scan" />
        <div className="dashboard-analysis-pill"><ChartNoAxesCombined size={15} /><span>MARKET STRUCTURE</span><i /><b>Visual analysis</b></div>
        <div className="dashboard-chart-crosshair" />
      </div>
    </section>
  );
}
