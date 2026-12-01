import { Activity, ChartCandlestick, ScanLine } from "lucide-react";

/**
 * Decorative, deterministic price-action illustration.
 * No external market data and deliberately no price labels are used.
 * The SVG/CSS animations honor prefers-reduced-motion.
 */
const closes = [
  60, 64, 62, 69, 72, 67, 70, 77, 81, 76, 73, 79, 86, 82, 88, 92,
  87, 85, 91, 97, 94, 102, 99, 104, 111, 107, 103, 109, 114, 111, 118, 116,
  122, 117, 120, 126, 124, 131, 127, 133, 136, 131, 138, 141, 137, 144,
];
const candles = closes.map((close, i) => {
  const open = i === 0 ? 56 : closes[i - 1];
  const wiggleUp = 3 + ((i * 7) % 8);
  const wiggleDown = 2 + ((i * 11) % 7);
  return { x: 14 + (i / (closes.length - 1)) * 1072, open, close, high: Math.max(open, close) + wiggleUp, low: Math.min(open, close) - wiggleDown };
});
const priceToY = (value: number) => 432 - (value - 60) * 3.4;
const path = candles.map((c, i) => `${i ? "L" : "M"}${c.x} ${priceToY(c.close).toFixed(1)}`).join(" ");

export function MarketAtmosphere({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`market-atmosphere${compact ? " market-atmosphere--compact" : ""}`} aria-hidden="true">
      <div className="market-ambient market-ambient-one" />
      <div className="market-ambient market-ambient-two" />
      <div className="market-chart-haze" />
      <svg className="market-background-chart" viewBox="0 0 1100 540" preserveAspectRatio="xMidYMid slice" role="presentation">
        <defs>
          <linearGradient id="twai-line-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#527b89" stopOpacity="0.1" />
            <stop offset=".46" stopColor="#78b6b2" stopOpacity=".65" />
            <stop offset="1" stopColor="#a4f6da" stopOpacity=".9" />
          </linearGradient>
          <linearGradient id="twai-chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#91d9c5" stopOpacity=".21" />
            <stop offset="1" stopColor="#91d9c5" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="twai-scan-beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a8f3e7" stopOpacity="0" />
            <stop offset=".5" stopColor="#a8f3e7" stopOpacity=".13" />
            <stop offset="1" stopColor="#a8f3e7" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="market-grid-lines">
          {Array.from({ length: 10 }, (_, i) => <line key={`v${i}`} x1={65 + i * 110} y1="40" x2={65 + i * 110} y2="530" />)}
          {Array.from({ length: 7 }, (_, i) => <line key={`h${i}`} x1="0" y1={65 + i * 70} x2="1100" y2={65 + i * 70} />)}
        </g>
        <path className="market-price-fill" d={`${path} L${candles[candles.length - 1].x} 515 L${candles[0].x} 515 Z`} fill="url(#twai-chart-fill)" />
        <g className="market-candles">
          {candles.map((c, i) => {
            const rising = c.close >= c.open;
            const top = priceToY(Math.max(c.close, c.open));
            const height = Math.max(2, Math.abs(priceToY(c.close) - priceToY(c.open)));
            return <g className={`market-candle${rising ? " is-up" : " is-down"}`} key={i}>
              <line x1={c.x} y1={priceToY(c.high)} x2={c.x} y2={priceToY(c.low)} />
              <rect x={c.x - 5} y={top} width="10" height={height} rx="1.3" />
            </g>;
          })}
        </g>
        <path className="market-flow-line" d={path} fill="none" stroke="url(#twai-line-grad)" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <g className="market-structure-lines">
          <path d="M570 204 H1020" />
          <path d="M760 132 H1090" />
        </g>
        <g className="market-target-ring" transform={`translate(${candles[38].x} ${priceToY(candles[38].close)})`}>
          <circle r="17" fill="none" stroke="#a3ead6" strokeWidth="1" strokeOpacity=".34" />
          <circle r="5" fill="#bcfff0" />
        </g>
        <rect className="market-scan-beam" x="0" y="0" width="1100" height="95" fill="url(#twai-scan-beam)" />
      </svg>
      <div className="market-analysis-card market-analysis-left">
        <span className="market-glass-icon"><ScanLine size={16} strokeWidth={1.5} /></span>
        <div><small>CHART INTELLIGENCE</small><strong>Structure scan</strong><span className="market-status"><i /> Analyzing patterns</span></div>
        <div className="market-scan-bars"><b /><b /><b /><b /><b /><b /><b /></div>
      </div>
      <div className="market-analysis-card market-analysis-right">
        <div className="market-analysis-card-head"><span><ChartCandlestick size={15} /> MARKET ANALYSIS</span><Activity size={16} /></div>
        <svg viewBox="0 0 230 61" preserveAspectRatio="none"><path d="M0 49 L16 39 L32 44 L49 20 L66 29 L85 18 L103 29 L120 13 L136 20 L154 9 L175 16 L193 5 L209 15 L230 4" fill="none" stroke="#a3dfcd" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><path d="M0 49 L16 39 L32 44 L49 20 L66 29 L85 18 L103 29 L120 13 L136 20 L154 9 L175 16 L193 5 L209 15 L230 4 L230 61 L0 61Z" fill="url(#twai-mini-fill)" /><defs><linearGradient id="twai-mini-fill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#a3dfcd" stopOpacity=".23"/><stop offset="1" stopColor="#a3dfcd" stopOpacity="0"/></linearGradient></defs></svg>
        <div className="market-analysis-foot"><span>Price action visualization</span><span className="market-dots">•••</span></div>
      </div>
    </div>
  );
}
