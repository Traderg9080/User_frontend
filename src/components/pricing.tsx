"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Crown, Plus } from "lucide-react";
import { pageCopy, faqs } from "@/data";
import { apiRequest } from "@/services/api-client";
import { Heading } from "./discovery";
import { Reveal } from "./ui";

type PublicPlan = {
  id: string;
  name: string;
  tier?: string;
  description?: string | null;
  price: number;
  currency: string;
  durationDays: number;
  trialDays?: number;
  credits?: number;
  modules?: string[];
  features?: string[];
  featured?: boolean;
  badgeText?: string | null;
  badgeColor?: string | null;
  accentColor?: string | null;
  compareAtPrice?: number | null;
  customCategory?: string | null;
  highlightText?: string | null;
  ctaLabel?: string | null;
  enabled?: boolean;
};

type PublicPlansResponse = { plans?: PublicPlan[] };

function humanizeModule(value: string) {
  return value
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: price % 1 === 0 ? 0 : 2,
    }).format(price);
  } catch {
    return `${currency || "USD"} ${price.toFixed(2)}`;
  }
}

function formatDuration(days: number) {
  if (days === 365) return "year";
  if (days === 30) return "month";
  if (days === 1) return "day";
  return `${days} days`;
}

function normalizePlanName(value?: string | null) {
  return (value ?? "")
    .trim()
    .replace(/\\s+plan$/i, "")
    .replace(/\\s+/g, " ")
    .toLocaleLowerCase();
}

export function Pricing({
  onChoose,
  currentPlanId,
  currentPlanName,
  hasActiveSubscription = false,
}: {
  onChoose: (plan: string, price: number, period: string, planId: string) => void;
  /** Exact active plan id returned by the authenticated subscription-access API. */
  currentPlanId?: string | null;
  /** Name fallback for older API responses that do not include a plan id. */
  currentPlanName?: string | null;
  hasActiveSubscription?: boolean;
}) {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    apiRequest<PublicPlansResponse>("/public/subscriptions/plans")
      .then((response) => {
        if (!active) return;
        const activePlans = Array.isArray(response?.plans)
          ? response.plans.filter(
              (plan) => plan && plan.enabled !== false && Boolean(plan.id) && Boolean(plan.name),
            )
          : [];
        setPlans(activePlans);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setPlans([]);
        setError(
          requestError instanceof Error
            ? requestError.message
            : "We could not load plans right now. Please try again.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryKey]);

  const visiblePlans = useMemo(
    () => [...plans].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))),
    [plans],
  );

  return (
    <section id="pricing" className="section">
      <div className="container">
        <Heading copy={pageCopy.pricing} />
        {loading ? (
          <div className="pricing-state" role="status" aria-live="polite">
            Loading currently available plans…
          </div>
        ) : error ? (
          <div className="pricing-state pricing-state-error" role="alert">
            <p>{error}</p>
            <button className="button button-secondary" onClick={() => setRetryKey((value) => value + 1)}>
              Try again
            </button>
          </div>
        ) : visiblePlans.length === 0 ? (
          <div className="pricing-state" role="status">
            <h3>No active plans are available right now.</h3>
            <p>Please check back soon or contact our team for plan information.</p>
            <a className="button button-secondary" href="/contact">Contact us</a>
          </div>
        ) : (
          <div className="pricing-grid">
            {visiblePlans.map((plan, index) => {
              const features = [
                ...(Array.isArray(plan.features) ? plan.features : []),
                ...(Array.isArray(plan.modules) ? plan.modules.map(humanizeModule) : []),
              ].filter(Boolean);
              const uniqueFeatures = [...new Set(features)].slice(0, 10);
              const duration = Math.max(1, Number(plan.durationDays) || 30);
              const period = formatDuration(duration);
              const price = Number(plan.price) || 0;
              const featured = Boolean(plan.featured);
              const isCurrentPlan = Boolean(
                hasActiveSubscription &&
                (currentPlanId
                  ? currentPlanId === plan.id
                  : normalizePlanName(currentPlanName) === normalizePlanName(plan.name)),
              );

              return (
                <Reveal
                  key={plan.id}
                  delay={index * 0.06}
                  className={`glass pricing-card ${featured ? "recommended" : ""} ${isCurrentPlan ? "is-current-plan" : ""}`}
                >
                  {isCurrentPlan ? (
                    <span className="twai-current-plan-badge"><Check size={12} /> CURRENT PLAN</span>
                  ) : (plan.badgeText || featured) && (
                    <span
                      className="recommended-label"
                      style={plan.badgeColor ? { background: plan.badgeColor, borderColor: plan.badgeColor } : undefined}
                    >
                      <Crown size={13} /> {plan.badgeText || "RECOMMENDED"}
                    </span>
                  )}
                  {plan.customCategory && (
                    <span
                      className="pricing-plan-category"
                      style={plan.accentColor ? { color: plan.accentColor } : undefined}
                    >
                      {plan.customCategory}
                    </span>
                  )}
                  <h3>{plan.name}</h3>
                  {plan.description && <p>{plan.description}</p>}
                  {plan.highlightText && <p className="pricing-plan-highlight">{plan.highlightText}</p>}
                  <div className="plan-price">
                    <motion.strong
                      key={`${plan.id}-${price}-${plan.currency}`}
                      initial={{ opacity: 0.3, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3 }}
                    >
                      {formatPrice(price, plan.currency)}
                    </motion.strong>
                    <span>/ {period}</span>
                    {Number(plan.compareAtPrice) > price && (
                      <s>{formatPrice(Number(plan.compareAtPrice), plan.currency)}</s>
                    )}
                  </div>
                  {plan.trialDays ? (
                    <p className="annual-note">{plan.trialDays} day trial included</p>
                  ) : (
                    <p className="annual-note">&nbsp;</p>
                  )}
                  <ul>
                    {uniqueFeatures.map((feature) => (
                      <li key={feature}>
                        <Check size={15} />
                        {feature}
                      </li>
                    ))}
                    {Number(plan.credits) > 0 && (
                      <li>
                        <Check size={15} />
                        {Number(plan.credits).toLocaleString()} included credits
                      </li>
                    )}
                  </ul>
                  <button
                    className={`button ${featured ? "button-primary" : "button-secondary"} ${isCurrentPlan ? "twai-current-plan-button" : ""}`}
                    onClick={() => onChoose(plan.name, price, period, plan.id)}
                    disabled={isCurrentPlan}
                    aria-label={isCurrentPlan ? `${plan.name} is your current active plan` : undefined}
                  >
                    {isCurrentPlan ? "Current plan" : plan.ctaLabel || (price === 0 ? "Get started" : "Choose plan")}
                  </button>
                </Reveal>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section id="faq" className="section">
      <div className="container">
        <Heading copy={pageCopy.faq} />
        <div className="faq-list">
          {faqs.map((faq, index) => (
            <Reveal className="glass faq-item" key={faq.question}>
              <h3>
                <button
                  id={`faq-question-${index}`}
                  aria-controls={`faq-answer-${index}`}
                  aria-expanded={open === index}
                  onClick={() => setOpen(open === index ? null : index)}
                >
                  {faq.question}
                  <span className={open === index ? "open" : ""}>
                    <Plus size={16} />
                  </span>
                </button>
              </h3>
              <AnimatePresence initial={false}>
                {open === index && (
                  <motion.div
                    id={`faq-answer-${index}`}
                    role="region"
                    aria-labelledby={`faq-question-${index}`}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                  >
                    <p>{faq.answer}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
