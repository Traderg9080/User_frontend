import type { Metadata } from "next";
import HelpAndResources from "@/components/dashboard/help-resources/HelpAndResources";

export const metadata: Metadata = {
  title: "Help & resources | Trader Bridge",
  description: "Your Trader Bridge help & resources workspace.",
};

export default function HelpAndResourcesRoute() {
  return <HelpAndResources />;
}
