import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

// Lightweight request throttling for this demo; production should use a durable,
// account-aware rate limiter and real server-validated authentication.
const recentRequests = new Map<string, { count: number; since: number }>();
function tooManyRequests(ip: string): boolean {
  const now = Date.now();
  for (const [key, value] of recentRequests) if (now - value.since > 120_000) recentRequests.delete(key);
  const state = recentRequests.get(ip);
  if (!state || now - state.since > 60_000) {
    recentRequests.set(ip, { count: 1, since: now });
    return false;
  }
  state.count++;
  return state.count > 15;
}

const systemPrompt = [
  "You are Trader World AI, a careful, clear, educational trading research assistant.",
  "You can explain markets, technical analysis, risk principles, broker comparisons, and trading workflows.",
  "You DO NOT have a connected live market feed, broker database, or web browsing in this deployment.",
  "Never invent current prices, price movements, recent headlines, broker conditions, or regulations.",
  "If asked about an event happening today or an asset's current movement, explicitly state you cannot verify live developments and ask for a current chart or reliable news source.",
  "When analyzing user-provided chart images, distinguish observations from uncertainty; don't promise performance or tell the user to trade.",
  "No personalized investment advice, guarantees, or unfounded forecasts. Keep responses helpful and succinct.",
].join("\n");

type IncomingMessage = { role: "user" | "assistant"; text: string };
type IncomingBody = { messages?: IncomingMessage[]; image?: string | null; context?: string };

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const expectedOrigin = new URL(request.url).origin;
  if (origin && origin !== expectedOrigin) {
    return NextResponse.json({ error: "Cross-origin AI requests are not permitted." }, { status: 403 });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (tooManyRequests(ip)) {
    return NextResponse.json({ error: "Too many AI requests. Please try again shortly." }, { status: 429 });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Live AI is not configured. Add OPENAI_API_KEY to your server environment and restart the app." }, { status: 503 });
  }
  let body: IncomingBody;
  try { body = await request.json() as IncomingBody; }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 40 ||
      body.messages.some((m) => !m || !["user", "assistant"].includes(m.role) || typeof m.text !== "string" || m.text.length > 3000)) {
    return NextResponse.json({ error: "Please provide a valid conversation." }, { status: 400 });
  }
  if (body.messages[body.messages.length - 1]?.role !== "user") {
    return NextResponse.json({ error: "The latest message must be from the user." }, { status: 400 });
  }
  if (body.image && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(body.image) || body.image.length > 5_650_000)) {
    return NextResponse.json({ error: "Image must be a PNG, JPG or WebP under 4 MB." }, { status: 400 });
  }
  const context = typeof body.context === "string" ? body.context.slice(0, 600) : "";
  const messages = body.messages.slice(-18).map((m, i, a) => ({
    role: m.role,
    content: m.role === "user" && i === a.length - 1 && body.image
      ? [{ type: "text", text: m.text }, { type: "image_url", image_url: { url: body.image } }]
      : m.text,
  }));
  try {
    const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        messages: [{ role: "system", content: `${systemPrompt}${context ? `\nUser-selected context: ${context}` : ""}` }, ...messages],
        temperature: 0.35,
        max_tokens: 850,
      }),
      signal: AbortSignal.timeout(45000),
      cache: "no-store",
    });
    if (!upstream.ok) {
      // Never leak upstream response bodies, which may contain sensitive details.
      return NextResponse.json({ error: `AI provider request failed (${upstream.status}). Check model access and server settings.` }, { status: 502 });
    }
    const data = await upstream.json();
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: "The provider returned an empty answer. Try again." }, { status: 502 });
    }
    return NextResponse.json({ answer: answer.trim() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The AI request could not complete. Check connectivity and retry." }, { status: 502 });
  }
}
