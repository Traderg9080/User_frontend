import type { Metadata } from "next";
import { HomeDashboardEntry } from "@/components/dashboard/home-entry";

export const metadata: Metadata = {
  title: "Trader Bridge | Finance AI Workspace",
  description: "Ask Trader Bridge AI and explore a unified trading research workspace.",
};

export default function Home() {
  return <HomeDashboardEntry />;
}
