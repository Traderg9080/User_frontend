import type { Metadata } from "next";
import CentralBankIntelligence from "@/components/dashboard/central-bank-intelligence/CentralBankIntelligence";

export const metadata: Metadata = {
  title: "Central Bank Intelligence | Trader Bridge",
  description: "Your Trader Bridge central bank intelligence workspace.",
};

export default function CentralBankIntelligenceRoute() {
  return <CentralBankIntelligence />;
}
