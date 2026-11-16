export type ChatMessage = { role: "user" | "assistant"; text: string };

export async function askTraderWorld(messages: ChatMessage[], image: string | null, context: string): Promise<string> {
  const response = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, image, context }),
  });
  let payload: { answer?: string; error?: string } = {};
  try { payload = await response.json(); } catch { /* invalid or empty response */ }
  if (!response.ok) throw new Error(payload.error || `AI request failed (${response.status}).`);
  if (!payload.answer) throw new Error("The AI service returned no answer.");
  return payload.answer;
}

export function imageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024) {
      reject(new Error("Attach a PNG, JPG or WebP image under 4 MB.")); return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
}
