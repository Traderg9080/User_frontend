import type { Metadata } from "next";
import ChartAndStrategyAi from "@/components/dashboard/chart-strategy-ai/ChartAndStrategyAi";

export const metadata: Metadata = {
  title: "Chart & Strategy AI | Trader Bridge",
  description: "Your Trader Bridge chart & strategy ai workspace.",
};

export default function ChartAndStrategyAiRoute() {
  return <ChartAndStrategyAi />;
}
