import type { Metadata } from "next";
import PropFirmComparison from "@/components/dashboard/prop-firm-comparison/PropFirmComparison";

export const metadata: Metadata = {
  title: "Prop firm comparison | Trader Bridge",
  description: "Your Trader Bridge prop firm comparison workspace.",
};

export default function PropFirmComparisonRoute() {
  return <PropFirmComparison />;
}
