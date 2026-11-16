"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowUpRight, Bell, BookOpen, BookMarked, Building2, CalendarDays,
  Calculator, ChartNoAxesCombined, CheckCheck, ChevronRight, CircleHelp, CreditCard,
  FileSearch, IdCard, Landmark, LayoutGrid, Newspaper, Search, ShieldCheck,
  Sparkles, Star, Users, WalletCards, X,
} from "lucide-react";
import { toolCategories, toolLibrary, toolPath, type ToolDefinition } from "@/lib/tool-library";

const toolIcons = {
  activity: Activity, bell: Bell, book: BookOpen, bookmark: BookMarked, building: Building2,
  calendar: CalendarDays, calculator: Calculator, chart: ChartNoAxesCombined, check: CheckCheck,
  "credit-card": CreditCard, "file-search": FileSearch, grid: LayoutGrid, help: CircleHelp,
  id: IdCard, landmark: Landmark, newspaper: Newspaper, shield: ShieldCheck,
  sparkles: Sparkles, star: Star, users: Users, wallet: WalletCards,
};

export function ToolLibrary({ embedded = false, onOpen }: {
  embedded?: boolean;
  onOpen?: (label: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof toolCategories)[number]>("All tools");
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return toolLibrary.filter((tool) =>
      (category === "All tools" || tool.category === category) &&
      (!q || `${tool.label} ${tool.description} ${tool.category}`.toLowerCase().includes(q))
    );
  }, [query, category]);
  return (
    <section className={`ai-library ${embedded ? "ai-library--embedded" : ""}`} aria-labelledby="library-heading">
      <div className="ai-library-heading">
        <div>
          <span className="ai-overline">YOUR RESEARCH WORKSPACE</span>
          <h1 id="library-heading">Explore the tool library<span className="ai-dot">.</span></h1>
          <p>Powerful tools, right where you need them. Choose a workspace to begin.</p>
        </div>
        {!embedded && <Link href="/" className="ai-library-home">Back to home <ArrowUpRight size={16} /></Link>}
      </div>
      <div className="ai-library-controls">
        <div className="ai-library-search">
          <Search size={19} aria-hidden="true" />
          <input aria-label="Search trading tools" placeholder="Search tools, features, or topics..." value={query} onChange={(event) => setQuery(event.target.value)} />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={17} /></button>}
          <kbd>Search</kbd>
        </div>
        <div className="ai-library-filter" role="group" aria-label="Filter tools by category">
          {toolCategories.map((item) => <button key={item} type="button" className={category === item ? "active" : ""} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
      </div>
      <div className="ai-library-results" aria-live="polite"><span>{results.length} {results.length === 1 ? "tool" : "tools"}</span><span>Explore at your pace</span></div>
      {results.length ? <div className="ai-tools-grid">
        {results.map((tool: ToolDefinition) => {
          const Icon = toolIcons[tool.icon as keyof typeof toolIcons] || Sparkles;
          return onOpen ? (
            <button key={tool.slug} type="button" className="ai-tool-card" onClick={() => onOpen(tool.label === "Help & resources" ? "Help" : tool.label)}>
              <span className="ai-tool-icon"><Icon size={20} strokeWidth={1.75} /></span>
              <span className="ai-tool-content"><span className="ai-tool-category">{tool.category}</span><strong>{tool.label}</strong><small>{tool.description}</small></span>
              <ChevronRight className="ai-tool-arrow" size={18} />
            </button>
          ) : (
            <Link key={tool.slug} href={toolPath(tool)} className="ai-tool-card">
              <span className="ai-tool-icon"><Icon size={20} strokeWidth={1.75} /></span>
              <span className="ai-tool-content"><span className="ai-tool-category">{tool.category}</span><strong>{tool.label}</strong><small>{tool.description}</small></span>
              <ChevronRight className="ai-tool-arrow" size={18} />
            </Link>
          );
        })}
      </div> : <div className="ai-library-empty"><Search size={26} /><strong>No tools found</strong><span>Try a different search or category.</span><button type="button" onClick={() => { setCategory("All tools"); setQuery(""); }}>Clear filters</button></div>}
      <p className="ai-library-note">Some existing modules contain illustrative data or demo screens. Live feeds and account services require their respective integrations.</p>
    </section>
  );
}
