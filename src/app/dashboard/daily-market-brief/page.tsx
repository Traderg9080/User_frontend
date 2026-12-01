import type { Metadata } from "next";
import DailyMarketBrief from "@/components/dashboard/daily-market-brief/DailyMarketBrief";

export const metadata: Metadata = {
  title: "Daily Market Brief | Trader Bridge",
  description: "Your Trader Bridge daily market brief workspace.",
};

export default function DailyMarketBriefRoute() {
  return <DailyMarketBrief />;
}
