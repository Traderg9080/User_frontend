import type { Metadata } from "next";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";

export const metadata: Metadata = {
  title: "AI Signal Analysis | Trader Bridge",
  description: "Generate a standalone, market-data-aware Trader Bridge AI trade signal.",
};

export default function AiSignalAnalysisRoute() {
  return <DashboardGate initialTab="AI Signal Analysis" />;
}
