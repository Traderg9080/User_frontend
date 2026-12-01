"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, ExternalLink, LoaderCircle, Search, ShieldCheck, Users, X } from "lucide-react";
import { getPropFirmCatalog, type PublicPropFirm } from "@/services/prop-firm-catalog";
import type { PropFirmCatalogPage } from "@/services/prop-firm-catalog";
import styles from "../comparison-catalog.module.css";

function valueText(value: string | number | boolean | null | undefined): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  const text = value == null ? "" : String(value).trim();
  return text || "Not provided";
}
function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Not available";
}

export default function PropFirmComparisonLive() {
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [market, setMarket] = useState("ALL");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PropFirmCatalogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<PublicPropFirm[]>([]);
  const [showComparison, setShowComparison] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getPropFirmCatalog({ page, pageSize: 24, search: submittedSearch, market })
      .then((result) => { if (active) setData(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load published prop firms."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, submittedSearch, market, refreshKey]);

  const toggleCompare = (firm: PublicPropFirm) => {
    setShowComparison(false);
    setSelected((current) => current.some((item) => item.id === firm.id)
      ? current.filter((item) => item.id !== firm.id)
      : current.length >= 3 ? current : [...current, firm]);
  };
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return <main className={styles.shell}>
    <header className={styles.hero}>
      <div><div className={styles.eyebrow}>TRADER BRIDGE / PROP FIRM DIRECTORY</div><h2 className={styles.title}>Prop firm comparison</h2><p className={styles.description}>Compare Admin-published evaluation firms, challenge plans, drawdown rules and payout terms. Review each firm’s own disclosures before purchasing a challenge.</p></div>
      <div className={styles.count}><strong>{data?.total ?? "—"}</strong>published firms</div>
    </header>

    <form className={styles.filters} onSubmit={(event) => { event.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); }}>
      <input className={styles.search} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search firm, market or platform…" aria-label="Search prop firms" />
      <select className={styles.select} value={market} onChange={(event) => { setPage(1); setMarket(event.target.value); }} aria-label="Filter by market">
        <option value="ALL">All markets</option><option value="Forex">Forex</option><option value="Crypto">Crypto</option><option value="Stocks">Stocks</option><option value="Indices">Indices</option><option value="Commodities">Commodities</option>
      </select>
      <button className={styles.action} type="submit"><Search size={15}/> Search firms</button>
    </form>

    {loading && <div className={styles.message}><LoaderCircle size={16}/> Loading published prop firm records from your account backend…</div>}
    {!loading && error && <div className={`${styles.message} ${styles.error}`} role="alert">{error}<div className={styles.cardActions}><button className={styles.secondary} type="button" onClick={() => setRefreshKey((value) => value + 1)}>Retry</button></div></div>}
    {!loading && !error && data && data.items.length === 0 && <div className={styles.message}>No published and active prop firms match these filters. Add and publish a firm in Admin → Prop Firm Management to make it available here.</div>}

    {!loading && !error && data && data.items.length > 0 && <div className={styles.grid}>
      {data.items.map((firm) => {
        const isSelected = selected.some((item) => item.id === firm.id);
        const plan = firm.challengePlans[0];
        return <article className={styles.card} key={firm.id}>
          <div className={styles.cardTop}>
            <div className={styles.brand}><div className={styles.logo}>{firm.logoUrl ? <img src={firm.logoUrl} alt={`${firm.name} logo`} loading="lazy"/> : <Users size={20}/>}</div><div><h3 className={styles.name}>{firm.name}</h3><p className={styles.meta}>{firm.headquarters || "Headquarters not provided"}{firm.foundedYear ? ` · Founded ${firm.foundedYear}` : ""}</p></div></div>
            <span className={styles.pill}>Published</span>
          </div>
          <p className={styles.copy}>{firm.description || "No description provided."}</p>
          <div className={styles.pills}>{firm.markets.slice(0, 5).map((item) => <span className={styles.pill} key={item}>{item}</span>)}{firm.platformNames.slice(0, 3).map((item) => <span className={styles.pill} key={item}>{item}</span>)}</div>
          <div className={styles.section}><div className={styles.sectionTitle}>Challenge plan{firm.challengePlans.length === 1 ? "" : "s"}</div>
            {firm.challengePlans.slice(0, 3).map((item) => <div className={styles.stats} key={item.id}>
              <div className={styles.stat}><span>{item.name || "Challenge"} · Account size</span><strong>{valueText(item.accountSize)}</strong></div>
              <div className={styles.stat}><span>Entry fee</span><strong>{valueText(item.entryFee)} {item.currency}</strong></div>
              <div className={styles.stat}><span>Profit target</span><strong>{valueText(item.profitTargetPhase1)} / {valueText(item.profitTargetPhase2)}</strong></div>
              <div className={styles.stat}><span>Max drawdown</span><strong>{valueText(item.maxDailyDrawdown)} daily / {valueText(item.maxTotalDrawdown)} total</strong></div>
            </div>)}
            {!firm.challengePlans.length && <p className={styles.disclaimer}>No challenge plans published.</p>}
          </div>
          <div className={styles.stats}>
            <div className={styles.stat}><span>Payout frequency</span><strong>{valueText(firm.payoutFrequency)}</strong></div>
            <div className={styles.stat}><span>First payout</span><strong>{valueText(firm.firstPayoutAfter)}</strong></div>
            <div className={styles.stat}><span>News trading</span><strong>{valueText(firm.newsTradingAllowed)}</strong></div>
            <div className={styles.stat}><span>Weekend holding</span><strong>{valueText(firm.weekendHoldingAllowed)}</strong></div>
          </div>
          <div className={styles.section}><div className={styles.sectionTitle}>Rules and disclosures</div><p className={styles.copy}>Consistency: {valueText(firm.consistencyRule)}</p><p className={styles.copy}>Prohibited strategies: {valueText(firm.prohibitedStrategies)}</p><p className={styles.copy}>Payout methods: {firm.payoutMethods.join(", ") || "Not provided"}</p><p className={styles.copy}><ShieldCheck size={13} style={{display:"inline",verticalAlign:"-2px"}}/> KYC: {valueText(firm.kycRequirements)}</p></div>
          <div className={styles.cardActions}>
            <button className={isSelected ? styles.action : styles.secondary} type="button" onClick={() => toggleCompare(firm)} disabled={!isSelected && selected.length >= 3}>{isSelected ? <Check size={14}/> : <Users size={14}/>} {isSelected ? "Selected" : "Compare"}</button>
            {firm.website && <a className={styles.secondary} href={firm.website} target="_blank" rel="noopener noreferrer">Official website <ExternalLink size={13}/></a>}
            {firm.referralUrl && <a className={styles.secondary} href={firm.referralUrl} target="_blank" rel="noopener noreferrer sponsored">Visit offer <ArrowUpRight size={13}/></a>}
          </div>
          <p className={styles.disclaimer}>Admin record updated {dateLabel(firm.updatedAt)}. Challenge terms, payout rules and eligibility must be independently checked. {firm.disclosures}</p>
        </article>;
      })}
    </div>}

    {data && data.total > data.pageSize && <div className={styles.pagination}><span>Page {data.page} of {totalPages} · {data.total} published firms</span><div className={styles.cardActions}><button className={styles.secondary} disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} type="button"><ChevronLeft size={14}/> Previous</button><button className={styles.secondary} disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} type="button">Next <ChevronRight size={14}/></button></div></div>}

    {selected.length > 0 && <div className={styles.compareBar}><strong>{selected.length} of 3 prop firms selected for comparison</strong><div className={styles.cardActions}><button className={styles.secondary} onClick={() => { setSelected([]); setShowComparison(false); }} type="button"><X size={14}/> Clear</button><button className={styles.action} disabled={selected.length < 2} onClick={() => setShowComparison((value) => !value)} type="button">{showComparison ? "Hide comparison" : "Compare selected"}</button></div></div>}

    {showComparison && selected.length >= 2 && <section className={styles.section} aria-label="Selected prop firm comparison"><h3 className={styles.name}>Prop firm comparison</h3><div className={styles.compareTableWrap}><table className={styles.compareTable}><thead><tr><th>Condition</th>{selected.map((firm) => <th key={firm.id}>{firm.name}</th>)}</tr></thead><tbody>{[
      ["Markets", (firm: PublicPropFirm) => firm.markets.join(", ") || "Not provided"],
      ["Platforms", (firm: PublicPropFirm) => firm.platformNames.join(", ") || "Not provided"],
      ["First plan", (firm: PublicPropFirm) => firm.challengePlans[0]?.name || "Not provided"],
      ["Account size", (firm: PublicPropFirm) => firm.challengePlans[0]?.accountSize || "Not provided"],
      ["Entry fee", (firm: PublicPropFirm) => firm.challengePlans[0] ? `${firm.challengePlans[0].entryFee} ${firm.challengePlans[0].currency}` : "Not provided"],
      ["Profit target", (firm: PublicPropFirm) => firm.challengePlans[0] ? `${firm.challengePlans[0].profitTargetPhase1} / ${firm.challengePlans[0].profitTargetPhase2}` : "Not provided"],
      ["Daily / total drawdown", (firm: PublicPropFirm) => firm.challengePlans[0] ? `${firm.challengePlans[0].maxDailyDrawdown} / ${firm.challengePlans[0].maxTotalDrawdown} · ${firm.challengePlans[0].drawdownType}` : "Not provided"],
      ["Profit split", (firm: PublicPropFirm) => firm.challengePlans[0]?.profitSplit || "Not provided"],
      ["Payout frequency", (firm: PublicPropFirm) => firm.payoutFrequency || "Not provided"],
      ["Payout methods", (firm: PublicPropFirm) => firm.payoutMethods.join(", ") || "Not provided"],
      ["News trading", (firm: PublicPropFirm) => valueText(firm.newsTradingAllowed)],
      ["EA / copy trading", (firm: PublicPropFirm) => `${valueText(firm.eaAllowed)} / ${valueText(firm.copyTradingAllowed)}`]
    ].map(([label, getter]) => <tr key={String(label)}><td>{String(label)}</td>{selected.map((firm) => <td key={firm.id}>{(getter as (f: PublicPropFirm) => string)(firm)}</td>)}</tr>)}</tbody></table></div></section>}
    <p className={styles.disclaimer}>Catalog source: Admin-published Trader Bridge records. Only active, published prop firms are visible. Challenge conditions and payouts are not guarantees and should be verified with each firm.</p>
  </main>;
}
