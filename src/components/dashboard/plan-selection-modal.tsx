"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Crown, X } from "lucide-react";
import { Pricing } from "@/components/pricing";
import "./plan-selection-modal.css";
import { getSubscriptionAccess, type SubscriptionAccess } from "@/services/subscription-access";

type Props = {
  open: boolean;
  currentPlan: string;
  onClose: () => void;
};

/** Reuses the live public pricing catalogue, but marks the current plan from
 * the authenticated subscription-access endpoint rather than assuming every
 * visible plan is purchasable. */
export function PlanSelectionModal({ open, onClose }: Props) {
  const [access, setAccess] = useState<SubscriptionAccess | null>(null);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setAccessLoading(true);
    setAccessError("");
    getSubscriptionAccess()
      .then((result) => {
        if (!active) return;
        setAccess(result);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAccess(null);
        setAccessError(error instanceof Error ? error.message : "We couldn't verify your subscription.");
      })
      .finally(() => {
        if (active) setAccessLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, retryKey]);

  if (!open) return null;

  const hasActiveSubscription = Boolean(access?.hasActiveSubscription && !access.isDefaultFree);
  const verifiedPlanName = hasActiveSubscription ? access?.planName ?? "Active plan" : "Free plan";
  const expiresLabel = hasActiveSubscription && access?.expiresAt
    ? new Date(access.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : null;

  const choosePlan = (plan: string, _price: number, _period: string, planId: string) => {
    if (!planId) return;
    const query = new URLSearchParams({ planId, plan });
    window.location.assign(`/register?${query.toString()}`);
  };

  return (
    <div
      className="twai-plan-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="twai-plan-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="twai-plan-modal-title"
      >
        <header className="twai-plan-modal-header">
          <div className="twai-plan-modal-heading">
            <span className="twai-plan-modal-eyebrow"><Crown size={13} /> ACCOUNT PLANS</span>
            <h2 id="twai-plan-modal-title">{hasActiveSubscription ? "Your subscription" : "Choose your plan"}</h2>
            <p>{hasActiveSubscription ? "Your approved subscription is active on this account." : "Compare the plans currently available for your Trader Bridge account."}</p>
          </div>
          <div className="twai-plan-modal-header-actions">
            <span className="twai-plan-current">
              Current plan
              <strong>{accessLoading ? "Checking…" : accessError ? "Unable to verify" : verifiedPlanName}</strong>
              {!accessLoading && expiresLabel && <small>Active until {expiresLabel}</small>}
            </span>
            <button type="button" className="twai-plan-modal-close" onClick={onClose} aria-label="Close plans">
              <X size={18} />
            </button>
          </div>
        </header>
        <div className="twai-plan-modal-body">
          {accessLoading ? (
            <div className="twai-plan-verifying" role="status" aria-live="polite">
              <span className="twai-plan-verifying-spinner" />
              <strong>Verifying your current subscription…</strong>
              <span>Checking your approved plan with the Trader Bridge account service.</span>
            </div>
          ) : accessError ? (
            <div className="twai-plan-access-error" role="alert">
              <strong>We couldn't verify your current subscription.</strong>
              <span>{accessError}</span>
              <button type="button" className="button button-secondary" onClick={() => setRetryKey((value) => value + 1)}>
                Retry verification
              </button>
            </div>
          ) : (
            <>
              {hasActiveSubscription && (
                <div className="twai-plan-active-notice" role="status">
                  <span className="twai-plan-active-dot" />
                  <div>
                    <strong>{verifiedPlanName} is active</strong>
                    <span>{expiresLabel ? `Your access is active until ${expiresLabel}.` : "Your approved plan is currently active."}</span>
                  </div>
                  <span className="twai-plan-active-status">ACTIVE</span>
                </div>
              )}
              <Pricing
                onChoose={choosePlan}
                currentPlanId={hasActiveSubscription ? access?.planId : null}
                currentPlanName={hasActiveSubscription ? access?.planName : null}
                hasActiveSubscription={hasActiveSubscription}
              />
            </>
          )}
        </div>
        <footer className="twai-plan-modal-footer">
          <span>Subscription status is verified against your authenticated account.</span>
          <a href="/pricing">Open full pricing page <ArrowUpRight size={13} /></a>
        </footer>
      </section>
    </div>
  );
}
