"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, Building2, Check, ChevronLeft, ChevronRight, ExternalLink, LoaderCircle, Search, ShieldCheck, X } from "lucide-react";
import { getBrokerCatalog, type PublicBroker, type BrokerCatalogPage } from "@/services/broker-catalog";
import styles from "../comparison-catalog.module.css";

function display(value: string | number | boolean | null | undefined): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  const text = value == null ? "" : String(value).trim();
  return text || "Not provided";
}
function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Not available";
}

export default function BrokerComparisonLive() {
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [market, setMarket] = useState("ALL");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BrokerCatalogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<PublicBroker[]>([]);
  const [showComparison, setShowComparison] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getBrokerCatalog({ page, pageSize: 24, search: submittedSearch, market })
      .then((result) => { if (active) setData(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load published brokers."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, submittedSearch, market, refreshKey]);

  const toggleCompare = (broker: PublicBroker) => {
    setShowComparison(false);
    setSelected((current) => current.some((item) => item.id === broker.id)
      ? current.filter((item) => item.id !== broker.id)
      : current.length >= 3 ? current : [...current, broker]);
  };
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return <main className={styles.shell}>
    <header className={styles.hero}>
      <div><div className={styles.eyebrow}>TRADER BRIDGE / BROKER DIRECTORY</div><h2 className={styles.title}>Broker comparison</h2><p className={styles.description}>Compare brokers published by Trader Bridge Admin. Review account conditions, markets, platforms and regulatory information before making your own checks.</p></div>
      <div className={styles.count}><strong>{data?.total ?? "—"}</strong>published brokers</div>
    </header>

    <form className={styles.filters} onSubmit={(event) => { event.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); }}>
      <input className={styles.search} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search broker, market or platform…" aria-label="Search brokers" />
      <select className={styles.select} value={market} onChange={(event) => { setPage(1); setMarket(event.target.value); }} aria-label="Filter by market">
        <option value="ALL">All markets</option><option value="Forex">Forex</option><option value="Crypto">Crypto</option><option value="Stocks">Stocks</option><option value="Indices">Indices</option><option value="Commodities">Commodities</option>
      </select>
      <button className={styles.action} type="submit"><Search size={15}/> Search brokers</button>
    </form>

    {loading && <div className={styles.message}><LoaderCircle size={16}/> Loading published broker records from your account backend…</div>}
    {!loading && error && <div className={`${styles.message} ${styles.error}`} role="alert">{error}<div className={styles.cardActions}><button className={styles.secondary} type="button" onClick={() => setRefreshKey((value) => value + 1)}>Retry</button></div></div>}
    {!loading && !error && data && data.items.length === 0 && <div className={styles.message}>No published and active brokers match these filters. Add and publish a broker in Admin → Broker Management to make it available here.</div>}

    {!loading && !error && data && data.items.length > 0 && <div className={styles.grid}>
      {data.items.map((broker) => {
        const isSelected = selected.some((item) => item.id === broker.id);
        const account = broker.accountTypes[0];
        return <article className={styles.card} key={broker.id}>
          <div className={styles.cardTop}>
            <div className={styles.brand}><div className={styles.logo}>{broker.logoUrl ? <img src={broker.logoUrl} alt={`${broker.name} logo`} loading="lazy"/> : <Building2 size={20}/>}</div><div><h3 className={styles.name}>{broker.name}</h3><p className={styles.meta}>{broker.headquarters || "Headquarters not provided"}{broker.foundedYear ? ` · Founded ${broker.foundedYear}` : ""}</p></div></div>
            <span className={styles.pill}>Published</span>
          </div>
          <p className={styles.copy}>{broker.description || "No description provided."}</p>
          <div className={styles.pills}>{broker.markets.slice(0, 5).map((item) => <span className={styles.pill} key={item}>{item}</span>)}{broker.platforms.slice(0, 3).map((item) => <span className={styles.pill} key={item}>{item}</span>)}</div>
          <div className={styles.stats}>
            <div className={styles.stat}><span>Minimum deposit</span><strong>{display(account?.minDeposit)}</strong></div>
            <div className={styles.stat}><span>Spread from</span><strong>{display(account?.spreadFrom)}</strong></div>
            <div className={styles.stat}><span>Commission / lot</span><strong>{display(account?.commissionPerLot)}</strong></div>
            <div className={styles.stat}><span>Maximum leverage</span><strong>{display(account?.leverage)}</strong></div>
          </div>
          <div className={styles.section}><div className={styles.sectionTitle}>Regulatory records</div>{broker.regulations.length ? broker.regulations.slice(0, 3).map((reg) => <p className={styles.copy} key={reg.id}><ShieldCheck size={13} style={{display:"inline",verticalAlign:"-2px"}}/> {reg.authority || "Regulator"} · {reg.jurisdiction || "Jurisdiction not provided"}{reg.licenseNumber ? ` · ${reg.licenseNumber}` : ""}</p>) : <p className={styles.disclaimer}>No regulatory records published.</p>}</div>
          <div className={styles.cardActions}>
            <button className={isSelected ? styles.action : styles.secondary} type="button" onClick={() => toggleCompare(broker)} disabled={!isSelected && selected.length >= 3}>{isSelected ? <Check size={14}/> : <Building2 size={14}/>} {isSelected ? "Selected" : "Compare"}</button>
            {broker.website && <a className={styles.secondary} href={broker.website} target="_blank" rel="noopener noreferrer">Official website <ExternalLink size={13}/></a>}
            {broker.referralUrl && <a className={styles.secondary} href={broker.referralUrl} target="_blank" rel="noopener noreferrer sponsored">Visit offer <ArrowUpRight size={13}/></a>}
          </div>
          <p className={styles.disclaimer}>Admin record updated {dateLabel(broker.updatedAt)}. Information and regulatory status must be independently verified. {broker.disclosures}</p>
        </article>;
      })}
    </div>}

    {data && data.total > data.pageSize && <div className={styles.pagination}><span>Page {data.page} of {totalPages} · {data.total} published brokers</span><div className={styles.cardActions}><button className={styles.secondary} disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} type="button"><ChevronLeft size={14}/> Previous</button><button className={styles.secondary} disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} type="button">Next <ChevronRight size={14}/></button></div></div>}

    {selected.length > 0 && <div className={styles.compareBar}><strong>{selected.length} of 3 brokers selected for comparison</strong><div className={styles.cardActions}><button className={styles.secondary} onClick={() => { setSelected([]); setShowComparison(false); }} type="button"><X size={14}/> Clear</button><button className={styles.action} disabled={selected.length < 2} onClick={() => setShowComparison((value) => !value)} type="button">{showComparison ? "Hide comparison" : "Compare selected"}</button></div></div>}

    {showComparison && selected.length >= 2 && <section className={styles.section} aria-label="Selected broker comparison"><h3 className={styles.name}>Broker comparison</h3><div className={styles.compareTableWrap}><table className={styles.compareTable}><thead><tr><th>Condition</th>{selected.map((broker) => <th key={broker.id}>{broker.name}</th>)}</tr></thead><tbody>{[
      ["Markets", (b: PublicBroker) => b.markets.join(", ") || "Not provided"],
      ["Platforms", (b: PublicBroker) => b.platforms.join(", ") || "Not provided"],
      ["Minimum deposit", (b: PublicBroker) => b.accountTypes[0]?.minDeposit || "Not provided"],
      ["Spread from", (b: PublicBroker) => b.accountTypes[0]?.spreadFrom || "Not provided"],
      ["Commission / lot", (b: PublicBroker) => b.accountTypes[0]?.commissionPerLot || "Not provided"],
      ["Leverage", (b: PublicBroker) => b.accountTypes[0]?.leverage || "Not provided"],
      ["Regulators", (b: PublicBroker) => b.regulations.map((r) => r.authority).filter(Boolean).join(", ") || "Not provided"],
      ["Supported countries", (b: PublicBroker) => b.supportedCountries.join(", ") || "Not specified"],
      ["Demo account", (b: PublicBroker) => display(b.demoAccount)],
      ["Islamic account", (b: PublicBroker) => display(b.islamicAccount)],
      ["Negative balance protection", (b: PublicBroker) => display(b.negativeBalanceProtection)],
      ["Deposit / withdrawal fees", (b: PublicBroker) => `${b.depositFee || "Not provided"} / ${b.withdrawalFee || "Not provided"}`]
    ].map(([label, getter]) => <tr key={String(label)}><td>{String(label)}</td>{selected.map((broker) => <td key={broker.id}>{(getter as (b: PublicBroker) => string)(broker)}</td>)}</tr>)}</tbody></table></div></section>}
    <p className={styles.disclaimer}>Catalog source: Admin-published Trader Bridge records. Only active, published brokers are visible. This directory is informational and is not an endorsement or regulatory verification.</p>
  </main>;
}
