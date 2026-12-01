"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import "./chat-ui.css";

/* ------------------------------ tiny, safe markdown renderer (no HTML injection) ------------------------------ */
const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\((https?:\/\/[^\s)]+)\))/;
const CHAT_HIGHLIGHT = /([+]\s*(?:[$€£₹]\s*)?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:%|USD|INR|EUR|GBP|JPY|CAD|AUD)?|[-−]\s*(?:[$€£₹]\s*)?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:%|USD|INR|EUR|GBP|JPY|CAD|AUD)?|\b(?:profitable|profit|gains?|bullish|uptrend|positive|wins?|winning|winner|upside|recovery|outperform|losses?|loss|losing|bearish|downtrend|negative|drawdown|decline|downside|underperform|risk|warning|caution|invalidation|stop[- ]?loss|volatility|uncertain|unconfirmed|leverage|exposure)\b)/gi;

function chatSemanticTone(value: string): "positive" | "negative" | "warning" | null {
  const text = value.trim().toLowerCase();
  if (/^[+]/.test(text) || /\b(profit|profitable|gain|gains|bullish|uptrend|positive|winning|winner|upside|recovery|outperform)\b/.test(text)) return "positive";
  if (/^[-−]/.test(text) || /\b(loss|losses|losing|negative|bearish|downtrend|drawdown|decline|downside|underperform)\b/.test(text)) return "negative";
  if (/\b(risk|warning|caution|invalidation|stop[- ]?loss|volatility|uncertain|unconfirmed|leverage|exposure)\b/.test(text)) return "warning";
  return null;
}

function textWithHighlights(value: string, key: string): ReactNode[] {
  const result: ReactNode[] = [];
  const pattern = new RegExp(CHAT_HIGHLIGHT.source, "gi");
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value)) !== null) {
    if (match.index > last) result.push(value.slice(last, match.index));
    const tone = chatSemanticTone(match[0]);
    result.push(<span key={`${key}-tone-${index++}`} className={tone ? `chat-md-tone-${tone}` : undefined}>{match[0]}</span>);
    last = pattern.lastIndex;
  }
  if (last < value.length) result.push(value.slice(last));
  return result.length ? result : [value];
}
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []; let rest = text, i = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) { out.push(...textWithHighlights(rest, `${key}-text-${i++}`)); break; }
    if (m.index > 0) out.push(...textWithHighlights(rest.slice(0, m.index), `${key}-text-${i++}`));
    const tok = m[0], k = `${key}-${i++}`;
    if (m[1]) out.push(<code key={k} className="chat-md-code">{tok.slice(1, -1)}</code>);
    else if (m[2] || m[3]) {
      const strongText = tok.slice(2, -2);
      const tone = chatSemanticTone(strongText);
      out.push(<strong key={k} className={tone ? `chat-md-tone-${tone}` : undefined}>{inline(strongText, k)}</strong>);
    }
    else if (m[4]) out.push(<em key={k}>{inline(tok.slice(1, -1), k)}</em>);
    else if (m[5]) out.push(<a key={k} href={m[6]} target="_blank" rel="noopener noreferrer">{tok.slice(1, tok.indexOf("]"))}</a>);
    rest = rest.slice(m.index + tok.length);
  }
  return out;
}
const isTableSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.includes("-");
const cells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

export function ChatMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0, b = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const key = `b${b++}`;
    if (/^```/.test(line.trim())) {
      const code: string[] = []; i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) code.push(lines[i++]);
      i++; blocks.push(<pre key={key} className="chat-md-pre"><code>{code.join("\n")}</code></pre>); continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) { const Tag = (`h${Math.min(h[1].length + 1, 5)}`) as "h2" | "h3" | "h4" | "h5"; const tone = chatSemanticTone(h[2]); blocks.push(<Tag key={key} className={`chat-md-h${tone ? ` chat-md-tone-${tone}` : ""}`}>{inline(h[2], key)}</Tag>); i++; continue; }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) { blocks.push(<hr key={key} className="chat-md-hr"/>); i++; continue; }
    if (line.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(line); i += 2; const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
      blocks.push(<div key={key} className="chat-md-table-wrap"><table className="chat-md-table"><thead><tr>{head.map((c, n) => <th key={n}>{inline(c, `${key}h${n}`)}</th>)}</tr></thead><tbody>{rows.map((r, n) => <tr key={n}>{head.map((_, c) => <td key={c}>{inline(r[c] ?? "", `${key}r${n}c${c}`)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push(<blockquote key={key} className="chat-md-quote">{inline(q.join(" "), key)}</blockquote>); continue;
    }
    const li = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;
    if (li.test(line)) {
      const items: { level: number; ordered: boolean; text: string; n: string }[] = [];
      while (i < lines.length && li.test(lines[i])) {
        const m = li.exec(lines[i])!; items.push({ level: Math.min(3, Math.floor(m[1].length / 2)), ordered: /\d/.test(m[2]), text: m[3], n: m[2] }); i++;
        while (i < lines.length && lines[i].trim() && !li.test(lines[i]) && /^\s{2,}\S/.test(lines[i])) { items[items.length - 1].text += " " + lines[i].trim(); i++; }
      }
      blocks.push(<ul key={key} className="chat-md-list">{items.map((it, n) => <li key={n} className={it.ordered ? "is-ordered" : ""} style={{ marginLeft: it.level * 18 }}>{it.ordered && <span className="chat-md-num">{it.n}</span>}<span>{inline(it.text, `${key}i${n}`)}</span></li>)}</ul>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|\s*>|\s*([-*•]|\d+[.)])\s)/.test(lines[i]) && !(lines[i].includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1]))) para.push(lines[i++]);
    if (!para.length) { para.push(lines[i++]); }
    blocks.push(<p key={key} className="chat-md-p">{para.map((l, n) => <span key={n}>{n > 0 && <br/>}{inline(l, `${key}p${n}`)}</span>)}</p>);
  }
  return <div className="chat-md">{blocks}</div>;
}

/** Hides half-typed markers while the answer is being revealed so the formatting never flickers. */
function closeOpenMarkers(partial: string): string {
  let t = partial;
  if ((t.match(/```/g) || []).length % 2) t += "\n```";
  else {
    if ((t.match(/\*\*/g) || []).length % 2) t += "**";
    if ((t.replace(/\*\*/g, "").match(/`/g) || []).length % 2) t += "`";
  }
  return t;
}

/** Reveals an answer progressively (typewriter style); click Skip to show it all. */
export function TypedMarkdown({ text, onTick, onDone }: { text: string; onTick?: () => void; onDone?: () => void }) {
  const [n, setN] = useState(0);
  const doneRef = useRef(onDone), tickRef = useRef(onTick);
  doneRef.current = onDone; tickRef.current = onTick;
  const skipRef = useRef(false);
  useEffect(() => {
    skipRef.current = false; setN(0);
    const step = Math.max(3, Math.ceil(text.length / 240));
    let cur = 0, raf = 0, last = performance.now();
    const loop = (now: number) => {
      if (skipRef.current) { setN(text.length); tickRef.current?.(); doneRef.current?.(); return; }
      if (now - last >= 16) { last = now; cur = Math.min(text.length, cur + step); setN(cur); tickRef.current?.(); }
      if (cur < text.length) raf = requestAnimationFrame(loop); else doneRef.current?.();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  const typing = n < text.length;
  return <div className="chat-typed">
    <ChatMarkdown text={typing ? closeOpenMarkers(text.slice(0, n)) : text}/>
    {typing && <><span className="chat-caret" aria-hidden="true"/><button type="button" className="chat-skip" onClick={() => { skipRef.current = true; }}>Skip animation</button></>}
  </div>;
}

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="chat-msg-action" aria-label="Copy answer" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); window.setTimeout(() => setDone(false), 1600); } catch { /* clipboard blocked */ } }}>{done ? <Check size={13}/> : <Copy size={13}/>}{done ? "Copied" : "Copy"}</button>;
}

/* ------------------------------ loading state: animated chart bars + live steps ------------------------------ */
const STEPS = ["Reading your question", "Pulling live prices", "Checking headlines and the economic calendar", "Applying your profile and the admin prompt", "Writing the answer"];
export function AssistantThinking() {
  const [step, setStep] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const a = window.setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1700);
    const b = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => { window.clearInterval(a); window.clearInterval(b); };
  }, []);
  return <div className="chat-thinking" role="status" aria-live="polite">
    <div className="chat-thinking-head">
      <span className="chat-bars" aria-hidden="true"><i/><i/><i/><i/><i/></span>
      <strong>Trader Bridge is working</strong>
      <span className="chat-dots" aria-hidden="true"><i/><i/><i/></span>
    </div>
    <ol className="chat-steps">{STEPS.map((label, n) => <li key={label} className={n < step ? "is-done" : n === step ? "is-active" : ""}><span className="chat-step-mark">{n < step ? <Check size={11}/> : null}</span>{label}</li>)}</ol>
    <div className="chat-progress" aria-hidden="true"><span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}/></div>
    {seconds >= 12 && <small className="chat-thinking-note">Still working… detailed answers can take up to a minute.</small>}
  </div>;
}
