import type { Metadata } from "next";
import Alerts from "@/components/dashboard/alerts/Alerts";

export const metadata: Metadata = {
  title: "Alerts | Trader Bridge",
  description: "Your Trader Bridge alerts workspace.",
};

export default function AlertsRoute() {
  return <Alerts />;
}
