import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const GUEST_DAILY_LIMIT = 2;
type GuestCounter = { count: number; day: string };
type QuotaReservation = { key: string; used: number; resetAt: string; storage: "upstash" | "instance-memory" };

type GuestQuotaResult =
  | { allowed: true; reservation: QuotaReservation; used: number; resetAt: string; storage: QuotaReservation["storage"] }
  | { allowed: false; used: number; resetAt: string; storage: QuotaReservation["storage"] };

// Local-development fallback. For a Vercel/serverless deployment, configure
// UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for a durable shared quota.
const memoryUsage = new Map<string, GuestCounter>();

function utcDay() {
  return new Date().toISOString().slice(0, 10);
}

function nextUtcMidnight() {
  const next = new Date();
  next.setUTCHours(24, 0, 0, 0);
  return next.toISOString();
}

function requestIp(request: NextRequest) {
  const forwarded = request.headers.get("x-vercel-forwarded-for")
    || request.headers.get("x-forwarded-for")
    || request.headers.get("x-real-ip")
    || "unknown";
  return forwarded.split(",")[0].trim().slice(0, 100) || "unknown";
}

async function reserveGuestQuestion(ip: string): Promise<GuestQuotaResult> {
  const day = utcDay();
  const resetAt = nextUtcMidnight();
  const fingerprint = createHash("sha256").update(ip).digest("hex").slice(0, 24);
  const key = `trader-bridge:guest-ai:${day}:${fingerprint}`;
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (redisUrl && redisToken) {
    const response = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
      body: JSON.stringify([["INCR", key], ["EXPIRE", key, 86400]]),
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Guest quota storage is unavailable.");
    const result = await response.json() as Array<{ result?: number | string; error?: string }>;
    if (result.some((item) => item.error)) throw new Error("Guest quota storage returned an error.");
    const used = Number(result?.[0]?.result);
    if (!Number.isFinite(used)) throw new Error("Guest quota storage returned an invalid count.");
    if (used > GUEST_DAILY_LIMIT) {
      await fetch(`${redisUrl}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
        body: JSON.stringify([["DECR", key]]),
        cache: "no-store",
      }).catch(() => undefined);
      return { allowed: false, used: GUEST_DAILY_LIMIT, resetAt, storage: "upstash" };
    }
    return { allowed: true, used, resetAt, storage: "upstash", reservation: { key, used, resetAt, storage: "upstash" } };
  }

  for (const [storedKey, counter] of memoryUsage) {
    if (counter.day !== day) memoryUsage.delete(storedKey);
  }
  const current = memoryUsage.get(key) ?? { count: 0, day };
  if (current.count >= GUEST_DAILY_LIMIT) {
    return { allowed: false, used: GUEST_DAILY_LIMIT, resetAt, storage: "instance-memory" };
  }
  current.count += 1;
  memoryUsage.set(key, current);
  // Keep the fallback bounded if an unusually large number of IPs visit.
  if (memoryUsage.size > 10000) {
    const firstKey = memoryUsage.keys().next().value;
    if (firstKey) memoryUsage.delete(firstKey);
  }
  return { allowed: true, used: current.count, resetAt, storage: "instance-memory", reservation: { key, used: current.count, resetAt, storage: "instance-memory" } };
}

async function releaseGuestQuestion(reservation: QuotaReservation) {
  if (reservation.storage === "upstash") {
    const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
    const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (redisUrl && redisToken) {
      await fetch(`${redisUrl}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
        body: JSON.stringify([["DECR", reservation.key]]),
        cache: "no-store",
      }).catch(() => undefined);
    }
    return;
  }
  const current = memoryUsage.get(reservation.key);
  if (current) {
    current.count = Math.max(0, current.count - 1);
    if (current.count === 0) memoryUsage.delete(reservation.key);
  }
}

function quotaPayload(used: number, resetAt: string, storage: string) {
  return { limit: GUEST_DAILY_LIMIT, used, remaining: Math.max(0, GUEST_DAILY_LIMIT - used), resetAt, storage };
}

const systemPrompt = [
  "You are Trader Bridge, a careful, clear, educational trading research assistant.",
  "You can explain markets, technical analysis, risk principles, broker comparisons, and trading workflows.",
  "You DO NOT have a connected live market feed, broker database, or web browsing in this guest endpoint.",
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

  let body: IncomingBody;
  try { body = await request.json() as IncomingBody; }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 40 ||
      body.messages.some((message) => !message || !["user", "assistant"].includes(message.role) || typeof message.text !== "string" || message.text.length > 3000)) {
    return NextResponse.json({ error: "Please provide a valid conversation." }, { status: 400 });
  }
  if (body.messages[body.messages.length - 1]?.role !== "user") {
    return NextResponse.json({ error: "The latest message must be from the user." }, { status: 400 });
  }
  if (body.image && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(body.image) || body.image.length > 5_650_000)) {
    return NextResponse.json({ error: "Image must be a PNG, JPG or WebP under 4 MB." }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Guest AI is not configured. Add OPENAI_API_KEY to the frontend server environment, or connect this route to your configured AI gateway." }, { status: 503 });
  }

  let reservation: QuotaReservation | undefined;
  try {
    const quota = await reserveGuestQuestion(requestIp(request));
    if (!quota.allowed) {
      return NextResponse.json({
        error: "Your two free AI questions for today have been used. Sign in or choose a plan to continue.",
        guestQuota: quotaPayload(quota.used, quota.resetAt, quota.storage),
      }, { status: 429, headers: { "Cache-Control": "no-store" } });
    }
    reservation = quota.reservation;

    const context = typeof body.context === "string" ? body.context.slice(0, 600) : "";
    const messages = body.messages.slice(-3).map((message, index, all) => ({
      role: message.role,
      content: message.role === "user" && index === all.length - 1 && body.image
        ? [{ type: "text", text: message.text }, { type: "image_url", image_url: { url: body.image } }]
        : message.text,
    }));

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
      await releaseGuestQuestion(reservation);
      reservation = undefined;
      return NextResponse.json({ error: `AI provider request failed (${upstream.status}). Check model access and server settings.` }, { status: 502 });
    }
    const data = await upstream.json();
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      await releaseGuestQuestion(reservation);
      reservation = undefined;
      return NextResponse.json({ error: "The provider returned an empty answer. Try again." }, { status: 502 });
    }
    return NextResponse.json({
      answer: answer.trim(),
      guestQuota: quotaPayload(reservation.used, reservation.resetAt, reservation.storage),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (reservation) await releaseGuestQuestion(reservation);
    const message = process.env.NODE_ENV === "development" && error instanceof Error
      ? error.message
      : "The AI request could not complete. Check connectivity and retry.";
    return NextResponse.json({ error: message }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
