import type { Metadata } from "next";
import CreditsAndUsage from "@/components/dashboard/credits-usage/CreditsAndUsage";

export const metadata: Metadata = {
  title: "Credits & Usage | Trader Bridge",
  description: "Your Trader Bridge credits & usage workspace.",
};

export default function CreditsAndUsageRoute() {
  return <CreditsAndUsage />;
}
