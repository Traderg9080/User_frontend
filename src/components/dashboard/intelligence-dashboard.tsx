"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight, ArrowUpRight, Bell, BookOpenText, BookMarked, BrainCircuit,
  CalendarDays, ChartCandlestick, ChevronRight, ClipboardCheck, Compass,
  IdCard, Layers3, LockKeyhole, MessageCircle, Plus, Search, Send,
  ShieldCheck, Sparkles, Star, Users, type LucideIcon,
} from "lucide-react";
import { toolLibrary } from "@/lib/tool-library";
import { DashboardHero } from "./dashboard-hero";

type Entry = { id: string; text: string; date: string };
type Alert = { id: string; symbol: string; price: number };
type Research = { id: string; title: string; updatedAt: string };

type IntelligenceDashboardProps = {
  profileName: string;
  watchlist: string[];
  entries: Entry[];
  alerts: Alert[];
  recentResearch: Research[];
  onNavigate: (page: string) => void;
  onAsk: (prompt: string) => void;
  onNewResearch: () => void;
  onOpenResearch: (id: string) => void;
};

const heroPrompts = [
  "Why is gold moving?",
  "Compare forex brokers",
  "Review my trading risk",
  "Analyze a chart",
];

const featureGroups: { name: string; sub: string; icon: LucideIcon; target: string; tone: string }[] = [
  { name: "Chart & Strategy AI", sub: "Read charts and test trade ideas", icon: ChartCandlestick, target: "Chart & Strategy AI", tone: "ice" },
  { name: "Broker intelligence", sub: "Compare trading conditions", icon: Compass, target: "Broker comparison", tone: "pearl" },
  { name: "Prop firm discovery", sub: "Explore challenge rules", icon: Users, target: "Prop firm comparison", tone: "mint" },
  { name: "Risk planner", sub: "Build your risk framework", icon: ShieldCheck, target: "Risk Planner", tone: "pearl" },
  { name: "Market intelligence", sub: "News and upcoming events", icon: CalendarDays, target: "Economic Calendar", tone: "mint" },
  { name: "Trading journal", sub: "Review the process behind trades", icon: BookOpenText, target: "Journal", tone: "ice" },
];

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function SectionHeading({ eyebrow, title, action, onAction }: { eyebrow: string; title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="intelligence-section-heading">
      <div><span className="intelligence-eyebrow">{eyebrow}</span><h2>{title}</h2></div>
      {action && onAction && <button type="button" className="intelligence-subtle-link" onClick={onAction}>{action}<ArrowUpRight size={15} /></button>}
    </div>
  );
}

export function IntelligenceDashboard({
  profileName, watchlist, entries, alerts, recentResearch, onNavigate, onAsk, onNewResearch, onOpenResearch,
}: IntelligenceDashboardProps) {
  const [prompt, setPrompt] = useState("");
  const [capital, setCapital] = useState("5000");
  const [riskPercent, setRiskPercent] = useState("1");
  const [filter, setFilter] = useState("");
  const [showAllTools, setShowAllTools] = useState(false);
  const validCapital = Number(capital);
  const validPercent = Number(riskPercent);
  const calculationValid = Number.isFinite(validCapital) && validCapital > 0 &&
    Number.isFinite(validPercent) && validPercent > 0 && validPercent <= 100;
  const riskAmount = calculationValid ? validCapital * validPercent / 100 : null;
  const matchingTools = useMemo(() => toolLibrary.filter((tool) => tool.slug !== "overview" &&
    `${tool.label} ${tool.description} ${tool.category}`.toLowerCase().includes(filter.trim().toLowerCase())), [filter]);

  function submitPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    if (value.length >= 3) onAsk(value);
  }

  return (
    <div className="intelligence-dashboard" aria-label="Trader World AI dashboard overview">
      <div className="intelligence-welcome-row">
        <div>
          <div className="intelligence-eyebrow"><span className="intelligence-status-dot" /> TRADER WORLD AI / YOUR WORKSPACE</div>
          <h1>Good to have you here, <span>{profileName.split(" ")[0]}.</span></h1>
          <p>Your research, risk tools and trading workflow — together in one place.</p>
        </div>
        <button type="button" className="intelligence-new-action" onClick={onNewResearch}><Plus size={16} /> New research</button>
      </div>

      <div className="intelligence-home-grid">
        <div className="intelligence-main-column">
          <div className="intelligence-hero-wrap"><DashboardHero onNavigate={onNavigate} /></div>
          <section className="intelligence-ask-card" aria-labelledby="intelligence-ask-title">
            <div className="intelligence-ask-header">
              <span className="intelligence-ai-orb"><Sparkles size={21} strokeWidth={1.7} /></span>
              <div><span className="intelligence-eyebrow">YOUR AI RESEARCH DESK</span><h2 id="intelligence-ask-title">Ask Trader World AI</h2></div>
              <span className="intelligence-no-live"><LockKeyhole size={12} /> Research tools</span>
            </div>
            <p>Research markets, compare providers or work through a trading idea in plain language.</p>
            <form className="intelligence-ask-form" onSubmit={submitPrompt}>
              <label className="sr-only" htmlFor="intelligence-prompt">Ask a trading question</label>
              <input id="intelligence-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)}
                placeholder="Ask anything about markets, brokers or risk…" minLength={3} maxLength={2000} />
              <button type="submit" disabled={prompt.trim().length < 3} aria-label="Open AI chat with question"><Send size={17} /></button>
            </form>
            <div className="intelligence-ask-prompts" aria-label="Suggested questions">
              {heroPrompts.map((text) => <button key={text} type="button" onClick={() => setPrompt(text)}>{text}<ArrowUpRight size={12} /></button>)}
            </div>
          </section>
        </div>

        <aside className="intelligence-side-column" aria-label="Workspace status and risk planning">
          <section className="intelligence-glass intelligence-status-card">
            <SectionHeading eyebrow="AT A GLANCE" title="Your workspace" />
            <div className="intelligence-status-grid">
              {[
                { icon: Layers3, value: toolLibrary.length - 1, label: "Tool screens", target: "Tool library" },
                { icon: Star, value: watchlist.length, label: "Watchlist items", target: "Watchlist" },
                { icon: BookOpenText, value: entries.length, label: "Journal entries", target: "Journal" },
                { icon: Bell, value: alerts.length, label: "Saved targets", target: "Alerts" },
              ].map(({ icon: Icon, value, label, target }) =>
                <button key={label} className="intelligence-stat-tile" onClick={() => onNavigate(target)} type="button" aria-label={`${label}: ${value}. Open ${target}`}>
                  <span className="intelligence-stat-title"><Icon size={15} /> {label}</span>
                  <strong>{value}</strong>
                </button>
              )}
            </div>
            <div className="intelligence-local-note"><span /> Workspace activity saved in this browser</div>
          </section>

          <section className="intelligence-glass intelligence-risk-widget">
            <div className="intelligence-risk-head"><span className="intelligence-round-icon"><ShieldCheck size={18}/></span><span className="intelligence-eyebrow">RISK & PLANNING</span></div>
            <h2>Know your risk before the trade.</h2>
            <div className="intelligence-risk-fields">
              <label>Account balance (USD)<input type="number" min="1" max="1000000000" step="any" value={capital} onChange={(e) => setCapital(e.target.value)} /></label>
              <label>Risk per trade (%)<input type="number" min="0.01" max="100" step="any" value={riskPercent} onChange={(e) => setRiskPercent(e.target.value)} /></label>
            </div>
            <div className="intelligence-risk-result" aria-live="polite"><span>Capital at risk</span><strong>{riskAmount === null ? "—" : currency.format(riskAmount)}</strong></div>
            {riskAmount === null && <p role="alert" className="intelligence-risk-error">Enter a positive balance and a risk percentage up to 100.</p>}
            <p className="intelligence-risk-disclaimer">Basic arithmetic only. Position sizing needs instrument and stop-distance details.</p>
            <button className="intelligence-inline-action" type="button" onClick={() => onNavigate("Risk Planner")}>Open full risk planner <ArrowRight size={15}/></button>
          </section>
        </aside>
      </div>

      <section className="intelligence-tools-section" aria-labelledby="intelligence-tools-title">
        <SectionHeading eyebrow="YOUR TRADING TOOLKIT" title="Explore your tools" action="All tools" onAction={() => onNavigate("Tool library")}/>
        <div className="intelligence-tool-grid">
          {featureGroups.map(({ name, sub, icon: Icon, target, tone }) => (
            <button type="button" key={name} className="intelligence-tool-tile intelligence-glass" onClick={() => onNavigate(target)}>
              <span className={`intelligence-tool-icon tone-${tone}`}><Icon size={21} strokeWidth={1.7}/></span>
              <span className="intelligence-tool-text"><strong>{name}</strong><small>{sub}</small></span>
              <ChevronRight size={16} className="intelligence-tool-arrow" />
            </button>
          ))}
        </div>
      </section>

      <div className="intelligence-lower-grid">
        <section className="intelligence-glass intelligence-recent-card">
          <SectionHeading eyebrow="YOUR RESEARCH" title="Continue where you left off" action="Open AI" onAction={() => onNavigate("AI assistant")}/>
          {recentResearch.length ? (
            <div className="intelligence-recents">
              {recentResearch.slice(0, 3).map((thread) => <button key={thread.id} type="button" onClick={() => onNavigate("AI assistant")}>
                <span className="intelligence-recent-icon"><MessageCircle size={17}/></span><span><strong>{thread.title}</strong><small>Saved AI conversation</small></span><ChevronRight size={16}/>
              </button>)}
            </div>
          ) : (
            <div className="intelligence-empty"><span className="intelligence-round-icon"><BrainCircuit size={21}/></span><strong>Your next insight starts here.</strong><p>New AI conversations will appear here when you save them in this browser.</p><button type="button" onClick={onNewResearch}>Start research <ArrowUpRight size={14}/></button></div>
          )}
        </section>
        <section className="intelligence-glass intelligence-routine-card">
          <SectionHeading eyebrow="YOUR DAILY ROUTINE" title="Build a better process" />
          {[
            { icon: IdCard, label: "Update Trader Passport", detail: "Your preferences, in one place", target: "Trader Passport" },
            { icon: ClipboardCheck, label: "Run pre-trade checklist", detail: "Plan before you enter", target: "Pre-Trade Checklist" },
            { icon: BookMarked, label: "Review saved analysis", detail: "Pick up previous research", target: "Saved analysis" },
          ].map(({ icon: Icon, label, detail, target }) => <button type="button" className="intelligence-routine-row" key={label} onClick={() => onNavigate(target)}>
            <span className="intelligence-recent-icon"><Icon size={17}/></span><span><strong>{label}</strong><small>{detail}</small></span><ChevronRight size={16}/>
          </button>)}
        </section>
      </div>

      <section className="intelligence-directory intelligence-glass">
        <div className="intelligence-directory-header">
          <SectionHeading eyebrow="CENTRAL LIBRARY" title="Find any tool" />
          <label className="intelligence-directory-search"><Search size={17}/><span className="sr-only">Search tools</span><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search tools..." /></label>
        </div>
        <div className="intelligence-directory-results">
          {(showAllTools || filter ? matchingTools : matchingTools.slice(0, 6)).map((tool) =>
            <button key={tool.slug} type="button" onClick={() => onNavigate(tool.label === "Help & resources" ? "Help" : tool.label)}><span>{tool.label}</span><ArrowUpRight size={14}/></button>
          )}
          {matchingTools.length === 0 && <p>No tools match that search.</p>}
        </div>
        {!filter && <button type="button" className="intelligence-view-all" onClick={() => setShowAllTools((previous) => !previous)}>{showAllTools ? "Show fewer tools" : `View all ${matchingTools.length} tools`}<ArrowRight size={15}/></button>}
      </section>
      <p className="intelligence-footer-note"><ShieldCheck size={14}/> Your account is a browser-local demo. Quotes and charts elsewhere in the workspace are illustrative, not live. Nothing here is investment advice.</p>
    </div>
  );
}
