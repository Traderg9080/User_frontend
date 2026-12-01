import type { Metadata } from "next";
import PreTradeChecklist from "@/components/dashboard/pre-trade-checklist/PreTradeChecklist";

export const metadata: Metadata = {
  title: "Pre-Trade Checklist | Trader Bridge",
  description: "Your Trader Bridge pre-trade checklist workspace.",
};

export default function PreTradeChecklistRoute() {
  return <PreTradeChecklist />;
}
