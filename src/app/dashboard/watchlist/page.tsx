import type { Metadata } from "next";
import Watchlist from "@/components/dashboard/watchlist/Watchlist";

export const metadata: Metadata = {
  title: "Watchlist | Trader Bridge",
  description: "Your Trader Bridge watchlist workspace.",
};

export default function WatchlistRoute() {
  return <Watchlist />;
}
