import type { Metadata } from "next";
import Overview from "@/components/dashboard/overview/Overview";

export const metadata: Metadata = {
  title: "Overview | Trader Bridge",
  description: "Your Trader Bridge overview workspace.",
};

export default function OverviewRoute() {
  return <Overview />;
}
