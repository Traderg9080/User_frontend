import type { Metadata } from "next";
import SavedAnalysis from "@/components/dashboard/saved-analysis/SavedAnalysis";

export const metadata: Metadata = {
  title: "Saved analysis | Trader Bridge",
  description: "Your Trader Bridge saved analysis workspace.",
};

export default function SavedAnalysisRoute() {
  return <SavedAnalysis />;
}
