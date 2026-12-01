"use client";

import { useRouter } from "next/navigation";
import { Pricing, Faq } from "@/components/pricing";
import { getCurrentUser } from "@/services/auth";

export default function PricingPage() {
  const router = useRouter();
  const handleChoose = async (plan: string, _price: number, _period: string, planId: string) => {
    if (!planId) return;
    const query = new URLSearchParams({ planId, plan });
    try {
      await getCurrentUser();
      router.push(`/dashboard/subscriptions?${query.toString()}`);
    } catch {
      router.push(`/register?${query.toString()}`);
    }
  };
  return (
    <main className="pricing-route" style={{ paddingTop: 112, minHeight: "100vh" }}>
      <Pricing onChoose={handleChoose} />
      <Faq />
    </main>
  );
}
