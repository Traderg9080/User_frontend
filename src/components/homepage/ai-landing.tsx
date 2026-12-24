"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowUp, BookOpen, ChartNoAxesCombined, ChevronDown, Crown, Headphones,
  Home as HomeIcon, LockKeyhole, LogIn, MoreHorizontal, Newspaper,
  Paperclip, Plus, Settings, ShieldCheck, Star, UserPlus, X,
} from "lucide-react";
import { clearStoredAccessToken, getCurrentUser, getStoredAccessToken } from "@/services/auth";
import { savePendingChart } from "@/lib/pending-chart";

type GuestMessage = { id: string; role: "user" | "assistant"; text: string };
type GuestQuota = { limit: number; used: number; remaining: number; resetAt?: string; storage?: string };
type AssistantResponse = { answer?: string; error?: string; guestQuota?: GuestQuota };

const GUEST_LIMIT = 2;
const GUEST_QUOTA_KEY = "tb_guest_ai_usage_v1";

function utcDay() {
  return new Date().toISOString().slice(0, 10);
}

function readGuestQuota(): GuestQuota {
  if (typeof window === "undefined") return { limit: GUEST_LIMIT, used: 0, remaining: GUEST_LIMIT };
  try {
    const raw = window.localStorage.getItem(GUEST_QUOTA_KEY);
    if (!raw) return { limit: GUEST_LIMIT, used: 0, remaining: GUEST_LIMIT };
    const parsed = JSON.parse(raw) as { day?: string; used?: number };
    const used = parsed.day === utcDay() && Number.isFinite(parsed.used) ? Math.min(GUEST_LIMIT, Math.max(0, Number(parsed.used))) : 0;
    return { limit: GUEST_LIMIT, used, remaining: Math.max(0, GUEST_LIMIT - used) };
  } catch {
    return { limit: GUEST_LIMIT, used: 0, remaining: GUEST_LIMIT };
  }
}

function saveGuestQuota(quota: GuestQuota) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_QUOTA_KEY, JSON.stringify({ day: utcDay(), used: Math.min(GUEST_LIMIT, Math.max(0, quota.used)) }));
  } catch { /* The server quota remains authoritative when browser storage is disabled. */ }
}

function fileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("The chart image could not be read."));
    reader.onerror = () => reject(new Error("The chart image could not be read."));
    reader.readAsDataURL(file);
  });
}

const lockedItems = [
  { label: "Learn", icon: BookOpen },
  { label: "Tools", icon: ChartNoAxesCombined },
  { label: "Markets", icon: ChartNoAxesCombined },
  { label: "Watchlist", icon: Star },
  { label: "News", icon: Newspaper },
];

export function AiHeader() {
  return null;
}

function GuestSidebar({ onLocked }: { onLocked: (name: string) => void }) {
  return (
    <aside id="tb-landing-sidebar" className="tb-landing-sidebar tb-guest-sidebar" aria-label="Trader Bridge workspace">
      <Link href="/" className="tb-sidebar-brand" aria-label="Trader Bridge home">
        <span className="tb-brand-mark"><ChartNoAxesCombined size={23} strokeWidth={2.4} /></span>
        <span>Trader Bridge</span>
      </Link>
      <nav className="tb-sidebar-nav">
        <Link href="/" className="tb-sidebar-link is-active"><HomeIcon size={19} /><span>Home</span></Link>
        {lockedItems.map(({ label, icon: Icon }) => (
          <button key={label} type="button" className="tb-sidebar-link tb-guest-locked-link" onClick={() => onLocked(label)}>
            <Icon size={19} /><span>{label}</span><LockKeyhole className="tb-lock-small" size={13} />
          </button>
        ))}
      </nav>
      <div className="tb-sidebar-bottom">
        <button type="button" className="tb-sidebar-link tb-guest-locked-link" onClick={() => onLocked("Help & Support")}>
          <Headphones size={19} /><span>Help &amp; Support</span><LockKeyhole className="tb-lock-small" size={13} />
        </button>
        <button type="button" className="tb-sidebar-link tb-guest-locked-link" onClick={() => onLocked("Settings")}>
          <Settings size={19} /><span>Settings</span><LockKeyhole className="tb-lock-small" size={13} />
        </button>
        <Link href="/pricing" className="tb-sidebar-plan">
          <span className="tb-plan-icon"><Crown size={17} /></span>
          <span><strong>Unlock your workspace</strong><small>Explore Trader Bridge plans</small></span>
          <ChevronDown className="tb-plan-arrow" size={16} />
        </Link>
      </div>
    </aside>
  );
}

export function AiLanding() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [messages, setMessages] = useState<GuestMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [quota, setQuota] = useState<GuestQuota>({ limit: GUEST_LIMIT, used: 0, remaining: GUEST_LIMIT });
  const [authCheckComplete, setAuthCheckComplete] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [lockedModule, setLockedModule] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  const quotaLabel = useMemo(() => `${quota.remaining} of ${GUEST_LIMIT} free AI questions left today`, [quota.remaining]);

  useEffect(() => {
    setQuota(readGuestQuota());
  }, []);

  // A saved token is validated server-side before restoring the signed-in dashboard.
  // Guest conversations are intentionally never persisted, so each new visit starts blank.
  useEffect(() => {
    let active = true;
    async function restoreSession() {
      if (!getStoredAccessToken()) {
        if (active) setAuthCheckComplete(true);
        return;
      }
      try {
        await getCurrentUser();
        if (active) router.replace("/dashboard");
      } catch {
        clearStoredAccessToken();
        if (active) setAuthCheckComplete(true);
      }
    }
    void restoreSession();
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    const node = transcriptRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, busy]);

  function pickFile(next: File | undefined) {
    setFileError("");
    if (!next) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(next.type) || next.size > 4 * 1024 * 1024) {
      setFileError("Attach a PNG, JPG or WebP image smaller than 4 MB.");
      return;
    }
    setFile(next);
  }

  function startNewChat() {
    setMessages([]);
    setPrompt("");
    setFile(null);
    setFileError("");
    setRequestError("");
    inputRef.current?.focus();
  }

  async function submit(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    const question = prompt.trim() || (file ? "Please analyze the attached chart image." : "");
    if (question.length < 3 || busy) { inputRef.current?.focus(); return; }

    // Signed-in users continue through their existing full assistant workspace.
    if (getStoredAccessToken()) {
      try {
        await getCurrentUser();
        sessionStorage.setItem("twai-pending-prompt", question.slice(0, 2000));
        if (file) await savePendingChart(file);
        router.push("/dashboard/ai");
        return;
      } catch {
        clearStoredAccessToken();
      }
    }

    const currentQuota = readGuestQuota();
    setQuota(currentQuota);
    if (currentQuota.remaining <= 0) {
      setRequestError("Your two free AI questions for today have been used. Sign up or choose a plan to continue.");
      return;
    }

    const userMessage: GuestMessage = { id: `${Date.now()}-user`, role: "user", text: question.slice(0, 2000) };
    const nextMessages = [...messages, userMessage].slice(-20);
    setMessages(nextMessages);
    setPrompt("");
    setRequestError("");
    setBusy(true);

    try {
      const image = file ? await fileAsDataUrl(file) : null;
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ messages: nextMessages.slice(-3).map(({ role, text }) => ({ role, text })), image }),
      });
      const data = await response.json() as AssistantResponse;
      if (!response.ok) {
        if (data.guestQuota) {
          setQuota(data.guestQuota);
          saveGuestQuota(data.guestQuota);
        }
        throw new Error(data.error || "The AI request could not complete. Please try again.");
      }
      const nextQuota = data.guestQuota || { limit: GUEST_LIMIT, used: currentQuota.used + 1, remaining: Math.max(0, GUEST_LIMIT - currentQuota.used - 1) };
      setQuota(nextQuota);
      saveGuestQuota(nextQuota);
      setMessages([...nextMessages, { id: `${Date.now()}-assistant`, role: "assistant", text: data.answer || "The AI returned an empty response." }]);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "The AI request could not complete. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function keyboard(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  }

  return (
    <div className="ai-landing tb-reference-layout tb-guest-workspace">
      <GuestSidebar onLocked={setLockedModule} />
      <div className="tb-landing-content tb-guest-content">
        <header className="tb-landing-topbar tb-guest-topbar">
          <div className="tb-guest-title-block">
            <span className="tb-topbar-caption">GUEST WORKSPACE</span>
            <span className="tb-guest-subcaption">Ask AI free · {GUEST_LIMIT} questions each day</span>
          </div>
          <div className="tb-topbar-actions tb-guest-actions">
            <span className="tb-guest-quota" aria-live="polite">{quotaLabel}</span>
            <div className="tb-more-wrap">
              <button className="tb-more-button" type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)}>
                <MoreHorizontal size={17} /> More
              </button>
              {moreOpen && (
                <div className="tb-more-menu" role="menu">
                  <Link role="menuitem" href="/pricing" onClick={() => setMoreOpen(false)}><Crown size={15} /> Plans &amp; Pricing</Link>
                  <Link role="menuitem" href="/tools" onClick={() => setMoreOpen(false)}><BookOpen size={15} /> Explore Tools</Link>
                  <a role="menuitem" href="#tb-about" onClick={() => setMoreOpen(false)}><ShieldCheck size={15} /> About Trader Bridge</a>
                  <Link role="menuitem" href="/contact" onClick={() => setMoreOpen(false)}><Headphones size={15} /> Contact &amp; Support</Link>
                </div>
              )}
            </div>
            {authCheckComplete && (
              <div className="tb-auth-actions" aria-label="Account access">
                <Link href="/login" className="tb-auth-button tb-signin-button"><LogIn size={14} /> Sign in</Link>
                <Link href="/register" className="tb-auth-button tb-signup-button"><UserPlus size={14} /> Sign up</Link>
              </div>
            )}
          </div>
        </header>

        <main className="tb-guest-main">
          {messages.length === 0 ? (
            <section className="tb-guest-welcome">
              <span className="tb-guest-eyebrow">TRADER BRIDGE · FINANCE AI</span>
              <h1>What would you like to understand?</h1>
              <p>Ask about markets, trading concepts, charts or finance. Start a new conversation whenever you visit.</p>
              <div className="tb-guest-feature-note"><ShieldCheck size={15} /> Two free AI questions per day. Other workspace modules require an account and an eligible plan.</div>
            </section>
          ) : (
            <section className="tb-guest-transcript" ref={transcriptRef} aria-label="Your new AI conversation" aria-live="polite">
              {messages.map((message) => (
                <article key={message.id} className={`tb-guest-message is-${message.role}`}>
                  <span className="tb-guest-message-label">{message.role === "user" ? "YOU" : "TRADER BRIDGE AI"}</span>
                  <p>{message.text}</p>
                </article>
              ))}
              {busy && <div className="tb-guest-thinking"><span className="tb-thinking-dots"><i /><i /><i /></span> Trader Bridge is preparing your answer…</div>}
            </section>
          )}

          <div className="tb-guest-composer-wrap">
            <form className="tb-guest-composer" onSubmit={submit} aria-label="Ask Trader Bridge AI">
              <textarea
                ref={inputRef}
                aria-label="Your question for Trader Bridge AI"
                maxLength={2000}
                rows={2}
                placeholder={quota.remaining > 0 ? "Ask anything about markets, trading or finance…" : "Your free AI questions for today are used"}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={keyboard}
                disabled={busy || quota.remaining <= 0}
              />
              {file && <div className="tb-guest-file"><Paperclip size={13} />{file.name}<button type="button" aria-label="Remove chart" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}><X size={13} /></button></div>}
              <div className="tb-guest-composer-footer">
                <div className="tb-guest-composer-left">
                  <input ref={fileRef} className="ai-visually-hidden" aria-label="Attach a chart image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => pickFile(event.currentTarget.files?.[0])} />
                  <button type="button" className="tb-guest-attach" onClick={() => fileRef.current?.click()} disabled={busy || quota.remaining <= 0}><Paperclip size={15} /> Attach chart</button>
                  <span className="tb-guest-remaining">{quota.remaining} free {quota.remaining === 1 ? "question" : "questions"} left today</span>
                </div>
                <button className="tb-guest-send" type="submit" aria-label="Send question" disabled={busy || quota.remaining <= 0 || (prompt.trim().length < 3 && !file)}>
                  <ArrowUp size={19} />
                </button>
              </div>
            </form>
            {fileError && <p className="tb-guest-error" role="alert">{fileError}</p>}
            {requestError && <div className="tb-guest-error-panel" role="alert">{requestError} {quota.remaining <= 0 && <><Link href="/register">Create an account</Link> or <Link href="/pricing">view plans</Link>.</>}</div>}
            <p className="tb-guest-disclaimer">Educational research only. AI responses are not financial advice or guaranteed trading signals.</p>
          </div>

          <section id="tb-about" className="tb-guest-about">
            <span>ABOUT TRADER BRIDGE</span>
            <p>A focused workspace for market learning, research and risk-aware trading decisions.</p>
          </section>
        </main>
        <footer className="tb-guest-footer"><span>© 2026 Trader Bridge</span><button type="button" onClick={startNewChat}><Plus size={14} /> New chat</button><Link href="/pricing">Plans</Link></footer>
      </div>

      {lockedModule && (
        <div className="tb-lock-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLockedModule(""); }}>
          <section className="tb-lock-dialog" role="dialog" aria-modal="true" aria-labelledby="tb-lock-title">
            <button className="tb-lock-close" type="button" aria-label="Close" onClick={() => setLockedModule("")}><X size={18} /></button>
            <span className="tb-lock-icon"><LockKeyhole size={21} /></span>
            <span className="tb-guest-eyebrow">GUEST WORKSPACE</span>
            <h2 id="tb-lock-title">{lockedModule} is locked</h2>
            <p>Sign in or create an account, then choose a package that includes this module to unlock the full Trader Bridge workspace.</p>
            <div className="tb-lock-actions"><Link href="/login" className="tb-lock-primary">Sign in</Link><Link href="/register" className="tb-lock-secondary">Sign up</Link></div>
            <Link className="tb-lock-pricing" href="/pricing">View plans &amp; pricing <Crown size={14} /></Link>
          </section>
        </div>
      )}
    </div>
  );
}
