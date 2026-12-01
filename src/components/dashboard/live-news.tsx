"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ExternalLink, Newspaper, RefreshCw, Search, Sparkles, X } from "lucide-react";
import { getLiveNews, type LiveNewsData, type LiveNewsItem } from "@/services/market-news";
import "./live-news.css";

type Props = { onAsk: (prompt: string) => void; onNavigate: (page: string) => void };
const categories = [{ label: "All", value: "" }, { label: "Forex", value: "FOREX" }, { label: "Crypto", value: "CRYPTO" }] as const;

function timeAgo(value: string | null): string {
  if (!value) return "time unknown";
  const diff = Math.max(0, Date.now() - new Date(value).getTime());
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  return new Date(value).toLocaleDateString([], { month: "short", day: "numeric" });
}

function Thumb({ item, className }: { item: LiveNewsItem; className: string }) {
  const [failed, setFailed] = useState(false);
  if (item.imageUrl && !failed) return <img className={className} src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>;
  return <div className={`${className} news-thumb-fallback ${item.category === "CRYPTO" ? "is-crypto" : "is-forex"}`} aria-hidden="true"><span>{(item.assets[0] ?? item.source).slice(0, 3).toUpperCase()}</span></div>;
}

/** Live Forex + Crypto news (provider articles + live RSS feeds), with a headline-tone pulse and one-click AI research. */
export function LiveNews({ onAsk, onNavigate }: Props) {
  const [category, setCategory] = useState<"" | "FOREX" | "CRYPTO">("");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [data, setData] = useState<LiveNewsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const busy = useRef(false);

  useEffect(() => { const t = window.setTimeout(() => setDebounced(query.trim()), 350); return () => window.clearTimeout(t); }, [query]);

  const load = useCallback(async (silent: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (silent) setRefreshing(true); else setLoading(true);
    try {
      const next = await getLiveNews({ category: category || undefined, q: debounced, limit: 40 });
      setData(next); setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load live news.");
    } finally { busy.current = false; setLoading(false); setRefreshing(false); }
  }, [category, debounced]);

  useEffect(() => { void load(false); }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => { if (!document.hidden) void load(true); }, 60_000);
    const clock = window.setInterval(() => setTick((n) => n + 1), 30_000); // keeps "x min ago" fresh
    return () => { window.clearInterval(t); window.clearInterval(clock); };
  }, [load]);
  void tick;

  const items = data?.items ?? [];
  const pulse = data?.pulse;
  const scored = pulse ? pulse.bullish + pulse.bearish + pulse.neutral : 0;
  const pct = (n: number) => (scored ? (n / scored) * 100 : 0);
  const mood = pulse?.average == null ? "No signal" : pulse.average >= 0.1 ? "Leaning bullish" : pulse.average <= -0.1 ? "Leaning bearish" : "Mixed / neutral";

  const askAbout = (item: LiveNewsItem) => onAsk(`Explain how this news could affect the market, which instruments it touches and what to watch next (research only, not financial advice).\n\nHeadline: ${item.title}\nSource: ${item.source}${item.publishedAt ? `\nPublished: ${new Date(item.publishedAt).toLocaleString()}` : ""}${item.summary ? `\nSummary: ${item.summary}` : ""}`);
  const askDigest = () => onAsk(`Give me a research digest of today's ${category ? category.toLowerCase() : "forex and crypto"} news and the main market themes.\n\nTop headlines:\n${items.slice(0, 8).map((i, n) => `${n + 1}. ${i.title} (${i.source})`).join("\n")}`);

  return <div className="news-live" aria-label="Trading News AI">
    <div className="news-head">
      <div>
        <div className="finance-eyebrow"><span className="finance-eyebrow-mark"/>TRADER WORLD / MARKET INTELLIGENCE</div>
        <h1>Trading News <span className="finance-heading-muted">AI</span></h1>
        <p>Live Forex and crypto headlines, tone of the market and one-click AI research.</p>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span className="finance-ticker-live"><i/> {data ? `Live · ${new Date(data.generatedAt).toLocaleTimeString()}` : "Connecting…"}</span>
        <button type="button" className="finance-outline-button" onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "spin" : ""}/> Refresh</button>
        <button type="button" className="finance-outline-button" onClick={askDigest} disabled={!items.length}><Sparkles size={14}/> AI digest</button>
      </div>
    </div>

    <div className="news-toolbar">
      <div className="finance-chart-periods" role="tablist" aria-label="News category">
        {categories.map((c) => <button key={c.label} type="button" role="tab" aria-selected={category === c.value} className={category === c.value ? "is-active" : ""} onClick={() => setCategory(c.value)}>{c.label}</button>)}
      </div>
      <label className="news-search"><Search size={15}/><span className="sr-only">Search news</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search headlines, assets (BTC, EUR, gold)…" maxLength={80}/>
        {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")} style={{ background: "transparent", border: 0, color: "inherit", cursor: "pointer" }}><X size={14}/></button>}
      </label>
    </div>

    <div className="news-layout">
      <section className="finance-panel">
        <div className="finance-panel-header"><div><span className="finance-kicker">LATEST HEADLINES</span><h2>Market news</h2></div><span className="finance-section-meta">{data ? `${data.total} stories` : ""}</span></div>
        {error && <div className="news-error" role="alert">{error} <button type="button" className="finance-text-link" onClick={() => void load(false)}>Retry</button></div>}
        {loading && !data && <>{[0, 1, 2, 3].map((n) => <div key={n} className="news-skeleton"/>)}</>}
        {!loading && !error && !items.length && <div className="news-empty"><Newspaper size={22}/><p>{debounced ? `No headlines match “${debounced}”.` : "No headlines available right now. They appear here automatically as soon as the feeds respond."}</p></div>}
        {items[0] && (() => {
          const hero = items.find((i) => i.imageUrl) ?? items[0];
          return <article className="news-hero">
            <Thumb item={hero} className="news-hero-img"/>
            <div className="news-hero-shade"/>
            <div className="news-hero-copy">
              <div className="news-meta" style={{ color: "rgba(255,255,255,.8)" }}><b style={{ color: "#fff" }}>{hero.source}</b><span>·</span><span>{timeAgo(hero.publishedAt)}</span><span className="news-badge" style={{ color: "#fff", borderColor: "rgba(255,255,255,.4)" }}>{hero.category}</span>{hero.tone !== "NEUTRAL" && <span className={`news-badge ${hero.tone === "BULLISH" ? "is-bullish" : "is-bearish"}`}>{hero.tone}</span>}</div>
              <a className="news-hero-title" href={hero.url} target="_blank" rel="noopener noreferrer">{hero.title}</a>
              <div className="news-foot"><a className="news-hero-btn" href={hero.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/> Read story</a><button type="button" className="news-hero-btn" onClick={() => askAbout(hero)}><Sparkles size={13}/> Ask AI</button></div>
            </div>
          </article>;
        })()}
        <div className="news-feed">
          {items.filter((i) => i.id !== (items.find((x) => x.imageUrl) ?? items[0]).id).map((item, index) => <article className="news-card" key={`${item.id}-${index}`}>
            <a href={item.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true" className="news-thumb-link"><Thumb item={item} className="news-thumb"/></a>
            <div className="news-body">
              <div className="news-meta">
                <b>{item.source}</b><span>·</span><span>{timeAgo(item.publishedAt)}</span>
                <span className="news-badge">{item.category === "FOREX" ? "FOREX" : "CRYPTO"}</span>
                {item.tone !== "NEUTRAL" && <span className={`news-badge ${item.tone === "BULLISH" ? "is-bullish" : "is-bearish"}`}>{item.tone}</span>}
              </div>
              <a className="news-title" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
              {item.summary && <p className="news-summary">{item.summary}</p>}
              <div className="news-foot">
                {item.assets.map((a) => <button key={a} type="button" className="news-chip" style={{ border: 0, cursor: "pointer" }} onClick={() => setQuery(a)}>{a}</button>)}
                <a className="news-ai-btn" href={item.url} target="_blank" rel="noopener noreferrer" aria-label="Open original article" style={{ marginLeft: "auto" }}><ExternalLink size={13}/> Read</a>
                <button type="button" className="news-ai-btn" style={{ marginLeft: 0 }} onClick={() => askAbout(item)}><Sparkles size={13}/> Ask AI</button>
              </div>
            </div>
          </article>)}
        </div>
      </section>

      <aside className="news-side">
        <section className="finance-panel">
          <div className="finance-panel-header" style={{ marginBottom: 4 }}><div><span className="finance-kicker">MARKET PULSE</span><h2>{mood}</h2></div></div>
          <p className="finance-side-helper">Headline tone across the {scored} stories shown (estimated from wording and provider sentiment).</p>
          <div className="news-pulse-bar" aria-hidden="true"><i style={{ width: `${pct(pulse?.bullish ?? 0)}%`, background: "#42ad98" }}/><i style={{ width: `${pct(pulse?.neutral ?? 0)}%`, background: "var(--finance-border)" }}/><i style={{ width: `${pct(pulse?.bearish ?? 0)}%`, background: "#d47c80" }}/></div>
          <div className="news-pulse-legend"><span>Bullish {pulse?.bullish ?? 0}</span><span>Neutral {pulse?.neutral ?? 0}</span><span>Bearish {pulse?.bearish ?? 0}</span></div>
        </section>
        <section className="finance-panel">
          <div className="finance-panel-header" style={{ marginBottom: 0 }}><div><span className="finance-kicker">IN THE HEADLINES</span><h2>Most mentioned</h2></div></div>
          <div className="news-assets">{data?.topAssets.length ? data.topAssets.map((a) => <button key={a.asset} type="button" className={debounced.toUpperCase() === a.asset ? "is-active" : ""} onClick={() => setQuery(a.asset)}>{a.asset}<small>{a.count}</small></button>) : <span className="finance-side-helper">Assets appear as stories load.</span>}</div>
        </section>
        <section className="finance-panel">
          <div className="finance-panel-header" style={{ marginBottom: 6 }}><div><span className="finance-kicker">DATA STATUS</span><h2>News sources</h2></div></div>
          {data?.sources.map((s) => <div className="news-source-row" key={s.name}><span>{s.name}</span><b>{s.count}</b></div>)}
          <p className="finance-side-helper" style={{ marginTop: 10 }}>
            {data ? `${data.feedStatus.liveFeedOk ? "Live feeds connected" : "Live feeds unreachable right now"} · ${data.feedStatus.providerArticles} provider articles${data.feedStatus.providerSyncedAt ? ` (latest ${timeAgo(data.feedStatus.providerSyncedAt)})` : ""}. Refreshes every minute.` : "Connecting to news feeds…"}
          </p>
          <button className="finance-side-action" type="button" onClick={() => onNavigate("Overview")}>Back to overview <ArrowUpRight size={15}/></button>
        </section>
      </aside>
    </div>
    <div className="finance-footer-info"><span>Headlines are for research only and are not financial advice. Tone labels are automated estimates.</span></div>
  </div>;
}
