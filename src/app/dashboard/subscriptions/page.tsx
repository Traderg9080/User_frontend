import type { Metadata } from "next";
import Subscriptions from "@/components/dashboard/subscriptions/Subscriptions";

export const metadata: Metadata = {
  title: "Subscriptions | Trader Bridge",
  description: "Your Trader Bridge subscriptions workspace.",
};

export default function SubscriptionsRoute() {
  return <Subscriptions />;
}
