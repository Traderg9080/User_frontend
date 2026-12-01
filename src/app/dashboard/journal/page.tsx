import type { Metadata } from "next";
import Journal from "@/components/dashboard/journal/Journal";

export const metadata: Metadata = {
  title: "Journal | Trader Bridge",
  description: "Your Trader Bridge journal workspace.",
};

export default function JournalRoute() {
  return <Journal />;
}
