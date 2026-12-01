import type { Metadata } from "next";
import Calculators from "@/components/dashboard/calculators/Calculators";

export const metadata: Metadata = {
  title: "Calculators | Trader Bridge",
  description: "Your Trader Bridge calculators workspace.",
};

export default function CalculatorsRoute() {
  return <Calculators />;
}
