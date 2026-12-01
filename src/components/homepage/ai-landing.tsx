"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowRight, ArrowUp, ArrowUpRight, ChartNoAxesCombined, Menu, Paperclip, ShieldCheck, Sparkles, X } from "lucide-react";
import { savePendingChart } from "@/lib/pending-chart";
import { MarketAtmosphere } from "@/components/homepage/market-atmosphere";
import { AuthGateModal } from "@/components/homepage/auth-gate-modal";
import { getCurrentUser } from "@/services/auth";

const suggestions = [
  { label: "Why is gold moving today?", icon: "âœ¦" },
  { label: "Analyze my trading chart", icon: "â–§" },
  { label: "Compare forex brokers", icon: "â—‡" },
  { label: "Calculate my position size", icon: "âŠž" },
];

export function AiHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="ai-header">
      <Link href="/" className="ai-logo" aria-label="Trader Bridge Home"><span className="ai-logo-mark"><ChartNoAxesCombined size={20} strokeWidth={2.2} /></span><span>trader world <b>ai</b></span></Link>
      <nav className={`ai-header-links ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
        <Link href="/tools" onClick={() => setMenuOpen(false)}>Explore tools</Link>
        <Link href="/pricing" onClick={() => setMenuOpen(false)}>Pricing</Link>
        <Link href="/login" onClick={() => setMenuOpen(false)}>Sign in</Link>
        <Link className="ai-get-started" href="/register" onClick={() => setMenuOpen(false)}>Get started <ArrowUpRight size={15} /></Link>
      </nav>
      <div className="ai-header-actions">
        <button className="ai-mobile-toggle" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>{menuOpen ? <X size={23}/> : <Menu size={23}/>}</button>
      </div>
    </header>
  );
}

export function AiLanding() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function pickFile(next: File | undefined) {
    setFileError("");
    if (!next) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(next.type) || next.size > 4 * 1024 * 1024) {
      setFileError("Attach a PNG, JPG or WebP image smaller than 4 MB.");
      return;
    }
    setFile(next);
  }

  async function start(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    if (prompt.trim().length < 3 && !file) { inputRef.current?.focus(); return; }
    try {
      sessionStorage.setItem("twai-pending-prompt", (prompt.trim() || "Analyze this chart image.").slice(0, 2000));
      if (file) await savePendingChart(file);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "The request could not be prepared.");
      return;
    }
    // Signed-in visitors go straight to the assistant; everyone else gets the sign in / sign up popup first.
    try {
      await getCurrentUser();
      router.push("/dashboard/ai");
    } catch {
      setAuthOpen(true);
    }
  }

  function keyboard(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault(); void start();
    }
  }

  return (
    <div className="ai-landing">
      <main className="ai-home-main">
        <MarketAtmosphere />
        <span className="market-illustrative-label">ILLUSTRATIVE CHART VISUAL · NOT LIVE DATA</span>
        <div className="ai-home-center">
          <div className="ai-intro-label"><Sparkles size={13} /> INTELLIGENCE FOR THE MODERN TRADER <span className="ai-intro-indicator" /></div>
          <h1>What can I help you<br /><span>explore today?</span></h1>
          <p className="ai-hero-subtitle">Analyze smarter. Explore deeper. Trade with perspective.</p>
          <form className="ai-prompt" onSubmit={start} aria-label="Ask Trader Bridge">
            <textarea ref={inputRef} aria-label="Your trading question" maxLength={2000} rows={3} placeholder="Ask anything about markets, trading, brokers, or risk..." value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={keyboard} />
            {file && <div className="ai-file-pill"><Paperclip size={13}/>{file.name}<button type="button" onClick={() => setFile(null)} aria-label="Remove chart attachment"><X size={13}/></button></div>}
            <div className="ai-prompt-footer"><div className="ai-prompt-options">
              <input className="ai-visually-hidden" ref={fileRef} aria-label="Attach chart image" type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(event) => pickFile(event.currentTarget.files?.[0])}/>
              <button type="button" className="ai-attach" onClick={() => fileRef.current?.click()} title="Select a chart image"><Paperclip size={18}/><span>Attach chart</span></button>
            </div><button className="ai-send" type="submit" aria-label="Start conversation" disabled={prompt.trim().length < 3 && !file}><ArrowUp size={19}/></button></div>
          </form>
          {fileError && <p className="ai-input-error" role="alert">{fileError}</p>}
          {file && <p className="ai-file-hint">Your selected file isn’t sent until you reattach it in the signed-in workspace.</p>}
          <p className="ai-try-label">Or try asking</p>
          <div className="ai-suggestions">{suggestions.map((s) => <button type="button" key={s.label} onClick={() => { setPrompt(s.label); inputRef.current?.focus(); }}><span aria-hidden="true">{s.icon}</span>{s.label}<ArrowRight className="ai-suggestion-arrow" size={14}/></button>)}</div>
          <div className="ai-hero-bottom"><ShieldCheck size={14}/><span>Built for research, reflection and risk-aware decisions.</span></div>
        </div>
      </main>
      <section id="pricing" className="ai-pricing-section" aria-label="Pricing information"><div><span className="ai-overline">SIMPLE, TRANSPARENT ACCESS</span><h2>Start with the tools you need.</h2><p>Explore the demo workspace first. Live AI requires a configured provider and some modules currently use illustrative data.</p></div><div><Link href="/register" className="ai-pricing-button">Create your workspace <ArrowUpRight size={16}/></Link><Link href="/tools" className="ai-pricing-link">Browse tools</Link></div></section>
      <AuthGateModal open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={() => { setAuthOpen(false); window.location.assign("/dashboard/ai"); }} />
      <footer className="ai-footer"><span>© 2026 Trader Bridge</span><span>Research assistance, not financial advice.</span><Link href="/contact">Contact</Link></footer>
    </div>
  );
}
