"use client";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Clock3, FileText, LifeBuoy, MessageCircle, Paperclip, Plus, RefreshCw, Send, X } from "lucide-react";
import { apiRequest } from "@/services/api-client";
import "./support-center.css";

type Attachment = { name: string; mimeType: string; size: number; data: string };
type SupportMessage = { id: string; senderType: "USER" | "ADMIN"; senderName?: string | null; body: string; attachments?: Attachment[] | null; createdAt: string };
type Ticket = { id: string; ticketNumber: string; subject: string; category: string; status: string; priority: string; createdAt: string; updatedAt: string; messages?: SupportMessage[]; _count?: { messages: number } };
type TicketListResponse = { success: boolean; data: { tickets: Ticket[] } };
type TicketResponse = { success: boolean; data: { ticket: Ticket } };
const categories = ["ACCOUNT", "BILLING", "SUBSCRIPTION", "TRADING", "TECHNICAL", "OTHER"];
const statusLabel: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", WAITING_FOR_USER: "Waiting for you", RESOLVED: "Resolved", CLOSED: "Closed" };
const readable = (value: string) => value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const formatTime = (value: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

async function toAttachment(file: File): Promise<Attachment> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return { name: file.name, mimeType: file.type || "application/octet-stream", size: file.size, data: `data:${file.type};base64,${btoa(binary)}` };
}

function Status({ value }: { value: string }) {
  const kind = value === "RESOLVED" || value === "CLOSED" ? "done" : value === "WAITING_FOR_USER" ? "waiting" : "active";
  return <span className={`support-status support-status-${kind}`}>{statusLabel[value] ?? readable(value)}</span>;
}

export function SupportCenter() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("ACCOUNT");
  const [newMessage, setNewMessage] = useState("");
  const [reply, setReply] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    try {
      const result = await apiRequest<TicketListResponse>("/user/support/tickets");
      setTickets(result.data.tickets ?? []);
      setError("");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to load your support tickets.";
      setError(message);
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) { setSelectedTicket(null); return; }
    try {
      const result = await apiRequest<TicketResponse>(`/user/support/tickets/${encodeURIComponent(id)}`);
      setSelectedTicket(result.data.ticket);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to open this ticket."); }
  }, []);

  useEffect(() => { void load(); const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 20000); return () => window.clearInterval(timer); }, [load]);
  useEffect(() => { if (selectedId) void loadDetail(selectedId); else setSelectedTicket(null); }, [selectedId, loadDetail]);
  useEffect(() => { const timer = window.setInterval(() => { if (selectedId && document.visibilityState === "visible") void loadDetail(selectedId); }, 12000); return () => window.clearInterval(timer); }, [selectedId, loadDetail]);

  const filteredTickets = useMemo(() => tickets.filter((ticket) => `${ticket.ticketNumber} ${ticket.subject} ${ticket.category}`.toLowerCase().includes(search.toLowerCase())), [tickets, search]);

  async function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const attachments = await Promise.all(files.map(toAttachment));
      const result = await apiRequest<TicketResponse>("/user/support/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject, category, message: newMessage, attachments }) });
      setShowNew(false); setSubject(""); setCategory("ACCOUNT"); setNewMessage(""); setFiles([]);
      await load(true); setSelectedId(result.data.ticket.id); setSelectedTicket(result.data.ticket);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit your support request."); }
    finally { setBusy(false); }
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedId || reply.trim().length < 2) { setError("Please write a reply of at least 2 characters."); return; }
    setBusy(true); setError("");
    try {
      const attachments = await Promise.all(replyFiles.map(toAttachment));
      const result = await apiRequest<TicketResponse>(`/user/support/tickets/${encodeURIComponent(selectedId)}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: reply, attachments }) });
      setSelectedTicket(result.data.ticket); setReply(""); setReplyFiles([]); await load(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not send your reply."); }
    finally { setBusy(false); }
  }

  return <section className="support-center">
    <header className="support-hero">
      <div className="support-hero-icon"><LifeBuoy size={22}/></div>
      <div><span className="support-eyebrow">TRADER BRIDGE CARE</span><h2>Help &amp; Support</h2><p>Talk directly with our support team and keep every conversation in one place.</p></div>
      <button className="support-primary" onClick={() => setShowNew(true)}><Plus size={17}/> New request</button>
    </header>

    {error && <div className="support-error"><AlertCircle size={16}/>{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={15}/></button></div>}

    <div className="support-layout">
      <aside className="support-ticket-list">
        <div className="support-list-head"><div><h3>Your requests</h3><span>{tickets.length} total tickets</span></div><button onClick={() => void load(true)} disabled={refreshing} aria-label="Refresh tickets"><RefreshCw size={16} className={refreshing ? "support-spin" : ""}/></button></div>
        <input className="support-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search ticket number or subject" />
        {loading ? <div className="support-empty">Loading your requests…</div> : filteredTickets.length ? filteredTickets.map((ticket) => <button key={ticket.id} className={`support-ticket-item ${selectedId === ticket.id ? "selected" : ""}`} onClick={() => { setSelectedId(ticket.id); setShowNew(false); }}>
          <div className="support-ticket-item-top"><b>{ticket.ticketNumber}</b><Status value={ticket.status}/></div><strong>{ticket.subject}</strong><div className="support-ticket-item-bottom"><span>{readable(ticket.category)}</span><span>{formatTime(ticket.updatedAt)}</span></div>
        </button>) : <div className="support-empty">{search ? "No matching requests." : "No support requests yet. Create one and our team will help."}</div>}
      </aside>

      <main className="support-conversation">
        {showNew ? <form className="support-form" onSubmit={createTicket}>
          <div className="support-panel-heading"><div><span className="support-eyebrow">NEW CONVERSATION</span><h3>How can we help?</h3></div><button type="button" className="support-icon-button" onClick={() => setShowNew(false)} aria-label="Close"><X size={18}/></button></div>
          <label>Subject<input required maxLength={180} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Briefly describe your issue"/></label>
          <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item} value={item}>{readable(item)}</option>)}</select></label>
          <label>Message<textarea required minLength={10} maxLength={8000} rows={6} value={newMessage} onChange={(event) => setNewMessage(event.target.value)} placeholder="Tell us what happened and what you need help with…"/></label>
          <label className="support-file-pick"><Paperclip size={16}/><span>{files.length ? `${files.length} file(s) attached` : "Attach files (up to 3; 1.5 MB each)"}</span><input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain" onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 3))}/></label>
          <div className="support-form-actions"><button type="button" className="support-secondary" onClick={() => setShowNew(false)}>Cancel</button><button className="support-primary" disabled={busy}>{busy ? "Submitting…" : "Submit request"} <Send size={15}/></button></div>
        </form> : selectedTicket ? <>
          <div className="support-panel-heading"><div><span className="support-eyebrow">{selectedTicket.ticketNumber}</span><h3>{selectedTicket.subject}</h3><div className="support-meta-line"><Status value={selectedTicket.status}/><span>{readable(selectedTicket.category)}</span><span>Updated {formatTime(selectedTicket.updatedAt)}</span></div></div><button className="support-icon-button" onClick={() => { setSelectedId(""); setSelectedTicket(null); }} aria-label="Close ticket"><X size={18}/></button></div>
          <div className="support-thread">{(selectedTicket.messages ?? []).map((message) => <article key={message.id} className={`support-message ${message.senderType === "USER" ? "mine" : "theirs"}`}><div className="support-message-author">{message.senderType === "USER" ? "You" : message.senderName || "Trader Bridge Support"}<time>{formatTime(message.createdAt)}</time></div><p>{message.body}</p>{Array.isArray(message.attachments) && message.attachments.map((attachment, index) => <a className="support-attachment" key={`${message.id}-${index}`} href={attachment.data} download={attachment.name} target="_blank" rel="noreferrer"><FileText size={14}/>{attachment.name}</a>)}</article>)}</div>
          {selectedTicket.status === "CLOSED" ? <div className="support-closed-note"><CheckCircle2 size={17}/> This ticket is closed. Create a new request for further assistance.</div> : <form className="support-reply" onSubmit={sendReply}><textarea value={reply} onChange={(event) => setReply(event.target.value)} rows={3} placeholder="Write a reply to the support team…"/><div className="support-reply-actions"><label className="support-file-pick compact"><Paperclip size={15}/><span>{replyFiles.length ? `${replyFiles.length} attached` : "Attach"}</span><input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain" onChange={(event) => setReplyFiles(Array.from(event.target.files ?? []).slice(0, 3))}/></label><button className="support-primary" disabled={busy || reply.trim().length < 2}>{busy ? "Sending…" : "Send reply"}<Send size={15}/></button></div></form>}
        </> : <div className="support-welcome"><div className="support-welcome-icon"><MessageCircle size={26}/></div><h3>We’re here to help.</h3><p>Select a support request to view its conversation, or create a new request to contact our team.</p><button className="support-primary" onClick={() => setShowNew(true)}><Plus size={16}/> Create a support request</button><div className="support-note"><Clock3 size={15}/> Replies and ticket updates refresh automatically while this page is open.</div></div>}
      </main>
    </div>
    <footer className="support-footnote"><CheckCircle2 size={14}/> Your support conversations are private to your account.</footer>
  </section>;
}
