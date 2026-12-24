import { api } from "@/services/api-client";

export type ChatMessage = { role: "user" | "assistant"; text: string };
export type AiUsageSnapshot = { totalTokens?:number;tokenSource?:string;costSource?:string; limit: number | null; used: number; remaining: number | null; resetsAt: string; inputTokens?: number; outputTokens?: number; estimatedCostUsd?: number; latencyMs?: number };
export type AssistantResult = { answer: string; meta: string; usage?: AiUsageSnapshot };

export class AssistantTokenLimitError extends Error {
  readonly canBuyWalletCredits: boolean;
  constructor(message: string, canBuyWalletCredits: boolean) { super(message); this.name = "AssistantTokenLimitError"; this.canBuyWalletCredits = canBuyWalletCredits; }
}

export class AssistantQuotaError extends Error {
  constructor(message: string) { super(message); this.name = "AssistantQuotaError"; }
}

type ChatApiResponse = {
  success: boolean; reply: string; model?: string; mode?: string; module?:string;
  prompt?: { name: string; version: number };
  liveData?: { prices: number; headlines: number; events: number; fetchedAt: string };
  usage?: AiUsageSnapshot;
};

/**
 * Sends the conversation to the Trader World backend (POST /user/ai/chat). The backend applies the admin-selected
 * AI model, the admin-managed prompt that matches the task, usage limits, and live prices, news and calendar data.
 */
export type AssistantMode = "general" | "chart" | "risk" | "news" | "calendar" | "brief" | "broker" | "journal" | "signal";
export type SignalSetupInput = {
  instrumentId: string;
  timeframe: "1m" | "5m" | "15m" | "30m" | "1H" | "4H" | "1D" | "1W";
  strategy: "Trend" | "Breakout" | "Pullback" | "Scalping" | "SMC" | "ICT" | "Price Action" | "Supply & Demand";
  session: "Any" | "Asian" | "London" | "New York";
};

export async function askTraderWorld(messages: ChatMessage[], image: string | null, context: string, mode?: AssistantMode, signalSetup?: SignalSetupInput, moduleKey?:string): Promise<AssistantResult> {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") throw new Error("The latest message must be from you.");
  const history = messages.slice(0, -1).slice(-12).map((m) => ({ role: m.role, content: m.text.slice(0, 4000) })).filter((m) => m.content.trim());
  // The API requires the history to be valid alternating context; drop a leading assistant-only fragment if any.
  while (history.length && history[0].role === "assistant" && history.length % 2 === 1) history.shift();
  try {
    const res = await api.post<ChatApiResponse>("/user/ai/chat", {
      message: last.text.slice(0, 4000),
      context: context.slice(0, 5000),
      history,
      ...(moduleKey ? {module:moduleKey}:{}),
      ...(mode ? { mode } : {}),
      ...(signalSetup ? { signalSetup } : {}),
      ...(image ? { image } : {}),
    }, { timeout: 90_000 });
    const data = res.data;
    if (!data?.reply) throw new Error("The AI service returned no answer.");
    const u=data.usage;
    const bits = [
      data.module || data.mode, data.model,
      u && u.inputTokens!=null && u.outputTokens!=null &&
        `${u.inputTokens} in · ${u.outputTokens} out · ${u.totalTokens??u.inputTokens+u.outputTokens} tokens (${u.tokenSource??"unknown"})`,
      u && (u.costSource==="unpriced" ? "Price unavailable" :
        u.estimatedCostUsd!=null ? `${u.costSource==="provider"?"Provider cost":u.costSource==="local"?"Local API cost":"Estimated cost"} $${u.estimatedCostUsd.toFixed(9).replace(/0{1,7}$/,"")}` : "")
    ].filter(Boolean);
    return { answer: data.reply, meta: bits.join(" · "), usage: data.usage };
  } catch (error) {
    const e = error as { status?: number; code?: string; message?: string; details?: unknown };
    if (e.status === 401) throw new Error("Please sign in again to use the AI assistant.");
    if (e.status === 402 && e.code === "AI_CREDITS_INSUFFICIENT") {
      throw new Error(`${e.message || "Your AI credit balance is too low."} Add credits from Credits & Usage or contact support.`);
    }
    if (e.status === 429 && e.code === "AI_TOKEN_LIMIT_REACHED") {
      const details = e.details && typeof e.details === "object" ? e.details as { walletCreditTopupEnabled?: unknown } : {};
      const canBuyWalletCredits = details.walletCreditTopupEnabled === true;
      throw new AssistantTokenLimitError(
        e.message || "Your included AI token allowance has been reached.",
        canBuyWalletCredits
      );
    }
    if (e.status === 429 && (e.code === "AI_DAILY_LIMIT" || e.code === "AI_DAILY_REQUEST_LIMIT")) {
      const details = e.details && typeof e.details === "object" ? e.details as { limit?: unknown; resetsAt?: unknown } : {};
      const limit = typeof details.limit === "number" && Number.isFinite(details.limit) ? details.limit : 2;
      const resetText = typeof details.resetsAt === "string" ? ` It resets at ${new Date(details.resetsAt).toLocaleString()}.` : " Your allowance resets at midnight UTC.";
      throw new AssistantQuotaError(`You have reached your daily limit of ${limit} AI analyses.${resetText} Upgrade your package to continue.`);
    }
    if (e.status === 503) throw new Error(e.message || "The AI assistant is not enabled yet. Ask the admin to enable text generation and select a model.");
    throw error instanceof Error ? error : new Error("AI request failed.");
  }
}

/** Reads a chart screenshot and downsizes it so it fits the API request limit. */
export function imageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
      reject(new Error("Attach a PNG, JPG or WebP image under 8 MB.")); return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.85, out = canvas.toDataURL("image/jpeg", quality);
        while (out.length > 1_700_000 && quality > 0.4) { quality -= 0.1; out = canvas.toDataURL("image/jpeg", quality); }
        if (out.length > 1_750_000) throw new Error("too large");
        resolve(out);
      } catch { reject(new Error("The image is too large or could not be processed. Try a smaller screenshot.")); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("The image could not be read.")); };
    img.src = url;
  });
}
