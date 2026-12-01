"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, SlidersHorizontal, UserRound, X } from "lucide-react";
import "./chat-ui.css";

export type ContextKey = "market" | "instrument" | "topic" | "style" | "experience" | "capital" | "risk";
export type ContextValues = Record<ContextKey, string>;
type Props = {
  values: ContextValues;
  instrumentChoices: Record<string, string[]>;
  topics: string[];
  styles: { label: string; detail: string }[];
  fromPassport: boolean;
  onChange: (key: ContextKey, value: string) => void;
  onUsePassport: () => void;
  onClear: () => void;
  disabled?: boolean;
};

const EXPERIENCE = ["Beginner", "Intermediate", "Advanced"];
const CAPITAL = ["Under $500", "$500 – $2,000", "$2,000 – $10,000", "Over $10,000"];
const RISK = ["Conservative", "Balanced", "Aggressive"];
const LABELS: Record<ContextKey, string> = { market: "Market", instrument: "Instrument", topic: "Focus", style: "Trading style", experience: "Experience", capital: "Capital", risk: "Risk profile" };

/** Tree-style filter: pick market → instrument → focus → style → experience → capital → risk. Prefilled from the Trader Passport. */
export function AssistantContextBar({ values, instrumentChoices, topics, styles, fromPassport, onChange, onUsePassport, onClear, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState<ContextKey>("market");
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const options: Record<ContextKey, string[]> = {
    market: Object.keys(instrumentChoices),
    instrument: instrumentChoices[values.market] ?? [],
    topic: topics,
    style: styles.map((s) => s.label),
    experience: EXPERIENCE, capital: CAPITAL, risk: RISK
  };
  const order: ContextKey[] = ["market", "instrument", "topic", "style", "experience", "capital", "risk"];
  const chips = order.filter((k) => values[k]);
  const pick = (key: ContextKey, value: string) => {
    onChange(key, values[key] === value ? "" : value);
    const next = order[order.indexOf(key) + 1];
    if (next && values[key] !== value) setBranch(next);
  };

  return <div className="ctx-bar" ref={root}>
    <button type="button" className={`ctx-trigger ${open ? "is-open" : ""}`} onClick={() => setOpen((o) => !o)} disabled={disabled} aria-expanded={open} aria-haspopup="tree">
      <SlidersHorizontal size={14}/> Research context <ChevronDown size={13} className="ctx-caret"/>
    </button>
    <div className="ctx-chips">
      {chips.length === 0 && <span className="ctx-empty">No filters: the AI answers generally</span>}
      {chips.map((k) => <span className="ctx-chip" key={k}><small>{LABELS[k]}</small>{values[k]}<button type="button" aria-label={`Clear ${LABELS[k]}`} onClick={() => onChange(k, "")} disabled={disabled}><X size={11}/></button></span>)}
    </div>
    {open && <div className="ctx-pop" role="tree" aria-label="Research context">
      <div className="ctx-pop-head"><strong>Set your research context</strong><span>{fromPassport ? "Prefilled from your Trader Passport. Change anything below." : "Pick what the AI should focus on."}</span></div>
      <div className="ctx-tree">
        {order.map((k) => {
          const isOpen = branch === k, list = options[k], disabledBranch = k === "instrument" && !values.market;
          return <div className={`ctx-branch ${isOpen ? "is-open" : ""}`} key={k} role="treeitem" aria-expanded={isOpen}>
            <button type="button" className="ctx-branch-head" onClick={() => setBranch(k)} disabled={disabledBranch}>
              {isOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}<span>{LABELS[k]}</span><em>{values[k] || (disabledBranch ? "choose a market first" : "not set")}</em>
            </button>
            {isOpen && !disabledBranch && <div className="ctx-options" role="group">
              {list.map((o) => <button type="button" key={o} className={values[k] === o ? "is-selected" : ""} onClick={() => pick(k, o)}>{o}{k === "style" ? <small>{styles.find((s) => s.label === o)?.detail}</small> : null}</button>)}
            </div>}
          </div>;
        })}
      </div>
      <div className="ctx-pop-foot">
        <button type="button" onClick={onUsePassport}><UserRound size={13}/> Use my Trader Passport</button>
        <button type="button" onClick={onClear}>Clear all</button>
        <button type="button" className="ctx-done" onClick={() => setOpen(false)}>Done</button>
      </div>
    </div>}
  </div>;
}
