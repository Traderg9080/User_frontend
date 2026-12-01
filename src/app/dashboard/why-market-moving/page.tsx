import type { Metadata } from "next";
import WhyMarketMoving from "@/components/dashboard/why-market-moving/WhyMarketMoving";

export const metadata: Metadata = {
  title: "Why Market Moving? | Trader Bridge",
  description: "Your Trader Bridge why market moving? workspace.",
};

export default function WhyMarketMovingRoute() {
  return <WhyMarketMoving />;
}
