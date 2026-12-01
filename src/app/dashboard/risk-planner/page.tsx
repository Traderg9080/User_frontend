import type { Metadata } from "next";
import RiskPlanner from "@/components/dashboard/risk-planner/RiskPlanner";

export const metadata: Metadata = {
  title: "Risk Planner | Trader Bridge",
  description: "Your Trader Bridge risk planner workspace.",
};

export default function RiskPlannerRoute() {
  return <RiskPlanner />;
}
