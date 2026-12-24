/**
 * Minimal static market illustration for the public landing page.
 * Deliberately decorative only: no live prices, fake indicators, floating cards or motion.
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
  return {
    x: 14 + (i / (closes.length - 1)) * 1072,
    open,
    close,
    high: Math.max(open, close) + wiggleUp,
    low: Math.min(open, close) - wiggleDown,
  };
});
const priceToY = (value: number) => 432 - (value - 60) * 3.4;
const path = candles.map((c, i) =>
  `${i ? "L" : "M"}${c.x} ${priceToY(c.close).toFixed(1)}`
).join(" ");

export function MarketAtmosphere({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`market-atmosphere${compact ? " market-atmosphere--compact" : ""}`} aria-hidden="true">
      <svg
        className="market-background-chart"
        viewBox="0 0 1100 540"
        preserveAspectRatio="xMidYMid meet"
        role="presentation"
      >
        <defs>
          <linearGradient id="twai-line-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#aab2bd" stopOpacity="0.08" />
            <stop offset="1" stopColor="#d8dde5" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id="twai-chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c5ccd5" stopOpacity=".07" />
            <stop offset="1" stopColor="#c5ccd5" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="market-grid-lines">
          {Array.from({ length: 10 }, (_, i) => (
            <line key={`v${i}`} x1={65 + i * 110} y1="40" x2={65 + i * 110} y2="530" />
          ))}
          {Array.from({ length: 7 }, (_, i) => (
            <line key={`h${i}`} x1="0" y1={65 + i * 70} x2="1100" y2={65 + i * 70} />
          ))}
        </g>
        <path
          className="market-price-fill"
          d={`${path} L${candles[candles.length - 1].x} 515 L${candles[0].x} 515 Z`}
          fill="url(#twai-chart-fill)"
        />
        <g className="market-candles">
          {candles.map((c, i) => {
            const rising = c.close >= c.open;
            const top = priceToY(Math.max(c.close, c.open));
            const height = Math.max(2, Math.abs(priceToY(c.close) - priceToY(c.open)));
            return (
              <g className={`market-candle${rising ? " is-up" : " is-down"}`} key={i}>
                <line x1={c.x} y1={priceToY(c.high)} x2={c.x} y2={priceToY(c.low)} />
                <rect x={c.x - 5} y={top} width="10" height={height} rx="1.3" />
              </g>
            );
          })}
        </g>
        <path
          className="market-flow-line"
          d={path}
          fill="none"
          stroke="url(#twai-line-grad)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
