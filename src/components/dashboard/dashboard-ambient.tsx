"use client";

/**
 * Decorative financial-market backdrop. Values are deterministic, illustrative
 * geometry rather than live quotes, recommendations, or a connected feed.
 */
const values = [45, 49, 46, 54, 57, 52, 61, 60, 64, 59, 69, 72, 67, 75, 79, 73, 80, 85, 81, 89, 84, 93, 90, 96, 101, 97, 105, 109, 103, 111, 116, 112, 119, 123, 118, 125, 130, 126, 136, 132, 140, 145, 139, 148, 153, 150, 157, 163];
const scale = (value: number) => 490 - value * 2.55;
const candles = values.map((close, index) => {
  const open = index === 0 ? 43 : values[index - 1];
  return { x: 27 + index * 24, open, close, high: Math.max(open, close) + 4 + (index % 3) * 2, low: Math.min(open, close) - 3 - (index % 4) };
});
const path = candles.map(({ x, close }, index) => `${index ? "L" : "M"}${x} ${scale(close).toFixed(1)}`).join(" ");

export function DashboardAmbient() {
  return <div className="twai-ambient" aria-hidden="true">
    <div className="twai-ambient-orb twai-ambient-orb-one" />
    <div className="twai-ambient-orb twai-ambient-orb-two" />
    <div className="twai-ambient-grid" />
    <svg className="twai-ambient-chart" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs>
        <linearGradient id="twai-premium-line" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#5b7be8" stopOpacity=".01"/><stop offset=".55" stopColor="#8096db" stopOpacity=".32"/><stop offset="1" stopColor="#b3c4ff" stopOpacity=".52"/></linearGradient>
        <linearGradient id="twai-premium-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#9db8f3" stopOpacity=".095"/><stop offset="1" stopColor="#6d8aff" stopOpacity="0"/></linearGradient>
      </defs>
      <g className="twai-ambient-guides">{Array.from({length: 10}, (_, i) => <line key={i} x1="0" x2="1200" y1={i * 55 + 15} y2={i * 55 + 15}/>)}</g>
      <path d={`${path} L1155 520 L27 520 Z`} fill="url(#twai-premium-fill)"/>
      <g className="twai-ambient-candles">{candles.map((c, index) => {
        const up = c.close >= c.open;
        const top = scale(Math.max(c.close, c.open));
        return <g key={index} className={up ? "is-up" : "is-down"}>
          <line x1={c.x} x2={c.x} y1={scale(c.high)} y2={scale(c.low)}/>
          <rect x={c.x - 4} y={top} width="8" height={Math.max(3, Math.abs(scale(c.close) - scale(c.open)))} rx="1.5"/>
        </g>;
      })}</g>
      <path d={path} className="twai-ambient-trace" stroke="url(#twai-premium-line)" />
    </svg>
    <div className="twai-ambient-sweep" />
  </div>;
}
