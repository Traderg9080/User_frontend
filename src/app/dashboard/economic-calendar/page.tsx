import type { Metadata } from "next";
import EconomicCalendar from "@/components/dashboard/economic-calendar/EconomicCalendar";

export const metadata: Metadata = {
  title: "Economic Calendar | Trader Bridge",
  description: "Your Trader Bridge economic calendar workspace.",
};

export default function EconomicCalendarRoute() {
  return <EconomicCalendar />;
}
