import type { Metadata } from "next";
import AiAssistant from "@/components/dashboard/ai-assistant/AiAssistant";

export const metadata: Metadata = {
  title: "AI assistant | Trader Bridge",
  description: "Your Trader Bridge ai assistant workspace.",
};

export default function AiAssistantRoute() {
  return <AiAssistant />;
}
