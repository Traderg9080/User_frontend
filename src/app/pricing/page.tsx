"use client";

import { useRouter } from "next/navigation";
import { Pricing, Faq } from "@/components/pricing";

export default function PricingPage() {
  const router = useRouter();
  const handleChoose = (plan: string, price: number, period: string) => {
    const query = new URLSearchParams({ plan, price: String(price), period });
    router.push(`/register?${query.toString()}`);
  };
  return (
    <main className="pricing-route" style={{ paddingTop: 112, minHeight: "100vh" }}>
      <Pricing onChoose={handleChoose} />
      <Faq />
    </main>
  );
}
