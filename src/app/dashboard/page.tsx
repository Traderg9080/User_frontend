import type { Metadata } from "next";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";

export const metadata: Metadata = {
  title: "Your Dashboard | Trader Bridge",
  description: "Your personal Trader Bridge workspace for market overview, watchlists, research, alerts and trading notes.",
};

export default function DashboardPage() {
  return <DashboardGate initialTab="Overview" />;
}
