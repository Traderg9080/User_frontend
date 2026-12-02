"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "@/services/api-client";
import type { SubscriptionAccess } from "@/services/subscription-access";
import { getUserCreditsOverview, submitManualWalletCreditTopup, type UserCreditsOverview } from "@/services/credits";
import {
  ArrowLeft, ArrowRight, BadgeCheck, Banknote, Check, ChevronRight, CircleHelp, Clock3, Copy,
  CreditCard, FileCheck2, LockKeyhole, RefreshCw, ShieldCheck, UploadCloud, Wallet, WalletCards, X,
} from "lucide-react";
import styles from "./subscription-center.module.css";

type PlanField = { id: string; label: string; type: string; value: string; options: string[] };
type Plan = {
  id: string; name: string; tier: string; description: string; price: number; currency: string;
  durationDays: number; trialDays: number; credits: number; modules: string[]; userModules: string[];
  features: string[]; enabled: boolean; featured: boolean; compareAtPrice: number | null;
  aiAnalysesPerDay?: number | null; aiTokensPerDay?: number | null; aiTokensPerMonth?: number | null; aiMonthlyBudgetUsd?: number | null;
  badgeText: string | null; ctaLabel: string | null; customCategory: string | null;
  highlightText: string | null; maxSubscribers: number | null; fields: PlanField[];
};
type PaymentOption = {
  id: string; name: string; asset: string; network: string; address: string; memo: string;
  instructions: string; minPaymentAmount: number; minConfirmations: number;
};
type PurchaseRequest = {
  id: string; planId: string; planName?: string; status: string; paymentMethod: string;
  amount: number; currency: string; txid: string; notes: string; requestedDays: number;
  submittedAt: string; verifiedAt: string | null; approvedAt: string | null; expiresAt: string | null;
};
type CenterData = {
  plans: Plan[]; paymentOptions: PaymentOption[]; requests: PurchaseRequest[]; access: SubscriptionAccess;
  wallet: { balance: number; status: "ACTIVE" | "SUSPENDED"; currencyCode: "INR" | "USD"; currencyPerCredit: number };
  walletPricing: { usdToInrRate: number };
  walletCheckoutEnabled: boolean;
};
type Envelope<T> = { success: boolean; data: T; message?: string };
type PaymentMethod = "CRYPTO" | "BANK" | "UPI" | "OTHER";

function formatPrice(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD", maximumFractionDigits: value % 1 ? 2 : 0 }).format(value); }
  catch { return `${currency || "USD"} ${value.toFixed(2)}`; }
}
function durationLabel(days: number) {
  if (days === 365) return "year";
  if (days === 30) return "month";
  if (days === 1) return "day";
  return `${days} days`;
}
function prettyStatus(status: string) {
  return status.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function statusTone(status: string) {
  if (status === "APPROVED") return styles.statusSuccess;
  if (status === "REJECTED") return styles.statusDanger;
  if (status === "VERIFIED") return styles.statusVerified;
  return styles.statusPending;
}
function humanize(value: string) { return value.replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function walletPurchaseQuote(plan: Plan, data: CenterData) {
  let amount = plan.price;
  if (plan.currency !== data.wallet.currencyCode) {
    const rate = data.walletPricing.usdToInrRate;
    if (!(rate > 0)) return null;
    if (plan.currency === "USD" && data.wallet.currencyCode === "INR") amount = plan.price * rate;
    else if (plan.currency === "INR" && data.wallet.currencyCode === "USD") amount = plan.price / rate;
    else return null;
  }
  return Math.max(1, Math.ceil((amount / data.wallet.currencyPerCredit) - 1e-9));
}

export function SubscriptionCenter({ moduleAccess, walletCredits = 0 }: { moduleAccess: SubscriptionAccess | null; walletCredits?: number }) {
  const [data, setData] = useState<CenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CRYPTO");
  const [walletId, setWalletId] = useState("");
  const [txid, setTxid] = useState("");
  const [notes, setNotes] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [walletPurchasing, setWalletPurchasing] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitMessage, setSubmitMessage] = useState("");
  const [copied, setCopied] = useState("");
  const [creditOverview, setCreditOverview] = useState<UserCreditsOverview | null>(null);
  const [creditCheckoutOpen, setCreditCheckoutOpen] = useState(false);
  const [creditPackCount, setCreditPackCount] = useState(1);
  const [creditPaymentMethod, setCreditPaymentMethod] = useState<"CRYPTO" | "UPI" | "BANK" | "OTHER">("UPI");
  const [creditPaymentReference, setCreditPaymentReference] = useState("");
  const [creditPaymentNotes, setCreditPaymentNotes] = useState("");
  const [creditPaymentProof, setCreditPaymentProof] = useState<File | null>(null);
  const [creditSubmitting, setCreditSubmitting] = useState(false);
  const [creditSubmitError, setCreditSubmitError] = useState("");
  const [creditSubmitMessage, setCreditSubmitMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [catalogResult, creditsResult] = await Promise.allSettled([
        api.get<Envelope<CenterData>>("/user/subscriptions/catalog", { timeout: 20000 }),
        getUserCreditsOverview(),
      ]);
      if (catalogResult.status !== "fulfilled") throw catalogResult.reason;
      const response = catalogResult.value;
      if (!response.data?.success || !response.data.data) throw new Error("Subscription information was not returned by the server.");
      setData(response.data.data);
      setWalletId((current) => current || response.data.data.paymentOptions[0]?.id || "");
      setCreditOverview(creditsResult.status === "fulfilled" ? creditsResult.value : null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load subscription plans.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const requestedPlanId = new URLSearchParams(window.location.search).get("planId");
    if (requestedPlanId) setSelectedPlanId(requestedPlanId);
  }, []);

  useEffect(() => {
    if (!selectedPlanId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedPlanId("");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedPlanId]);

  const plans = useMemo(() => data?.plans ?? [], [data?.plans]);
  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId) ?? null;
  const activePlan = data?.access?.planName || moduleAccess?.planName || "Free";
  const activeExpiry = data?.access?.expiresAt || moduleAccess?.expiresAt || null;
  const currentPlanId = data?.access?.planId || moduleAccess?.planId || null;
  const requests = data?.requests ?? [];
  const paymentOptions = data?.paymentOptions ?? [];
  const creditTopup = creditOverview?.walletCreditTopup ?? null;
  const creditWallet = creditOverview?.wallet ?? null;
  const creditPackPrice = (creditTopup?.priceInr ?? 0) * creditPackCount;
  const creditPackCredits = (creditTopup?.creditsPerPack ?? 0) * creditPackCount;
  const estimatedPackTokens = creditTopup?.autoTokenConversionEnabled
    ? creditPackCredits * creditTopup.aiTokensPerCredit : 0;
  const hasPendingCreditRequest = Boolean(creditTopup?.requests?.some((request) => request.status === "PENDING"));
  const walletQuote = selectedPlan && data ? walletPurchaseQuote(selectedPlan, data) : null;
  const walletCanPay = Boolean(data && selectedPlan && walletQuote !== null && data.wallet.status === "ACTIVE" && data.wallet.balance >= walletQuote);

  useEffect(() => {
    if (selectedPlanId && plans.some((plan) => plan.id === selectedPlanId)) return;
    if (selectedPlanId && plans.length) setSelectedPlanId("");
  }, [selectedPlanId, plans]);

  async function copyValue(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied((current) => current === key ? "" : current), 1600);
    } catch { setSubmitError("Clipboard access is unavailable in this browser. Please copy the address manually."); }
  }

  async function submitWalletPurchase() {
    if (!selectedPlan || !data) return;
    setSubmitError("");
    setSubmitMessage("");
    const quotedCredits = walletPurchaseQuote(selectedPlan, data);
    if (data.wallet.status !== "ACTIVE") { setSubmitError("Your wallet is suspended. Contact support before using wallet checkout."); return; }
    if (quotedCredits === null) { setSubmitError(`Your wallet is ${data.wallet.currencyCode}, but this plan uses ${selectedPlan.currency}. Ask Admin to configure the USD/INR conversion rate.`); return; }
    if (data.wallet.balance < quotedCredits) { setSubmitError(`Insufficient wallet balance. This plan requires ${quotedCredits.toLocaleString("en-IN")} credits; your balance is ${data.wallet.balance.toLocaleString("en-IN")} credits.`); return; }
    const idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `wallet-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setWalletPurchasing(true);
    try {
      const response = await api.post<Envelope<{ debitCredits: number; planRewardCredits: number; walletBalance: number }>>("/user/subscriptions/wallet-purchase", { planId: selectedPlan.id, idempotencyKey }, { timeout: 30000 });
      setSubmitMessage(response.data?.message || `Subscription activated. ${response.data?.data?.debitCredits ?? quotedCredits} wallet credits used.`);
      setSelectedPlanId("");
      await load();
      // Refresh entitlement-dependent menus and features after immediate wallet activation.
      window.setTimeout(() => window.location.reload(), 900);
    } catch (requestError) {
      setSubmitError(requestError instanceof Error ? requestError.message : "Wallet purchase could not be completed.");
    } finally { setWalletPurchasing(false); }
  }

  async function submitWalletCreditPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!creditTopup?.enabled || creditSubmitting) return;
    if (hasPendingCreditRequest) { setCreditSubmitError("You already have a wallet-credit request waiting for Admin review."); return; }
    if (creditPaymentReference.trim().length < 3) { setCreditSubmitError("Enter the payment transaction reference or UTR."); return; }
    if (!creditPaymentProof) { setCreditSubmitError("Attach your payment receipt before submitting."); return; }
    setCreditSubmitError("");
    setCreditSubmitMessage("");
    setCreditSubmitting(true);
    try {
      const idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `tb-plan-center-credit-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await submitManualWalletCreditTopup({
        packCount: creditPackCount, paymentMethod: creditPaymentMethod,
        paymentReference: creditPaymentReference.trim(), notes: creditPaymentNotes.trim(),
        idempotencyKey, proof: creditPaymentProof,
      });
      setCreditSubmitMessage("Wallet-credit purchase submitted. Credits will be added after Admin verifies your payment.");
      setCreditPaymentReference("");
      setCreditPaymentNotes("");
      setCreditPaymentProof(null);
      setCreditCheckoutOpen(false);
      await load();
    } catch (requestError) {
      setCreditSubmitError(requestError instanceof Error ? requestError.message : "Unable to submit the wallet-credit purchase request.");
    } finally {
      setCreditSubmitting(false);
    }
  }

  async function submitPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPlan) return;
    setSubmitError("");
    setSubmitMessage("");
    if (selectedPlan.price <= 0) {
      setSubmitError("This is a free or complimentary plan. Contact support to activate it.");
      return;
    }
    if (paymentMethod === "CRYPTO" && paymentOptions.length > 0 && !paymentOptions.some((option) => option.id === walletId)) {
      setSubmitError("Select one of the configured receiving wallets.");
      return;
    }
    if (txid.trim().length < 3) {
      setSubmitError("Enter the payment transaction reference or TXID.");
      return;
    }

    const selectedWallet = paymentOptions.find((option) => option.id === walletId);
    const walletContext = paymentMethod === "CRYPTO" && selectedWallet
      ? `\nSelected receiving wallet: ${selectedWallet.name} | ${selectedWallet.asset} / ${selectedWallet.network} | ${selectedWallet.address}${selectedWallet.memo ? ` | Memo: ${selectedWallet.memo}` : ""}`
      : "";
    const userNotes = [notes.trim(), walletContext.trim()].filter(Boolean).join("\n");
    const form = new FormData();
    form.append("metadata", JSON.stringify({
      planId: selectedPlan.id,
      paymentMethod,
      txid: txid.trim(),
      notes: userNotes,
      hasProof: Boolean(proof),
    }));
    if (proof) form.append("proof", proof);

    console.log("[checkout] submitting", { planId: selectedPlan.id, paymentMethod, hasProof: Boolean(proof), file: proof ? { name: proof.name, type: proof.type, size: proof.size } : null });
    setSubmitting(true);
    try {
      await api.post("/user/subscriptions/requests", form, { timeout: 60000, headers: { "Content-Type": undefined } });
      console.log("[checkout] submitted OK");
      setSubmitMessage("Payment request submitted. Your plan will activate after the admin team verifies and approves it.");
      setTxid("");
      setNotes("");
      setProof(null);
      setSelectedPlanId("");
      await load();
    } catch (requestError) {
      console.error("[checkout] submit FAILED:", requestError);
      setSubmitError(requestError instanceof Error ? requestError.message : "Could not submit the payment request.");
    } finally { setSubmitting(false); }
  }

  return (
    <div className={styles.root}>
      <div className={styles.pageHeader}>
        <div>
          <div className={styles.eyebrow}><CreditCard size={14} /> ACCOUNT / SUBSCRIPTION</div>
          <h2>Plans &amp; billing</h2>
          <p>Choose a package, submit payment details and track activation from one place.</p>
        </div>
        <button type="button" className={styles.refreshButton} onClick={() => void load()} disabled={loading}>
          <RefreshCw size={15} className={loading ? styles.spin : ""} /> Refresh
        </button>
      </div>

      <section className={styles.currentPlan}>
        <div className={styles.currentIcon}><BadgeCheck size={20} /></div>
        <div className={styles.currentCopy}>
          <span>YOUR CURRENT PACKAGE</span>
          <strong>{activePlan}</strong>
          <small>{data?.access?.hasActiveSubscription || moduleAccess?.hasActiveSubscription
            ? `Active${activeExpiry ? ` · expires ${new Date(activeExpiry).toLocaleDateString()}` : ""}`
            : "Free access · choose a package to unlock more workspace tools"}</small>
        </div>
        <div className={styles.walletCreditsPill} aria-live="polite"><Wallet size={17} /><span><small>WALLET CREDITS</small><strong>{Number.isFinite(walletCredits) ? walletCredits.toLocaleString() : "â€”"}</strong></span></div><div className={styles.currentRight}><ShieldCheck size={15} /> Access is confirmed by your account</div>
      </section>

      {submitMessage && <div className={styles.successNotice} role="status"><Check size={17} /> {submitMessage}</div>}
      {error && <div className={styles.errorNotice} role="alert">{error} <button onClick={() => void load()}>Try again</button></div>}

      {loading && !data ? (
        <div className={styles.loading}><RefreshCw size={18} className={styles.spin} /> Loading packages configured by the admin…</div>
      ) : data && (
        <>
          <div className={styles.sectionHeading}>
            <div><span>AVAILABLE PACKAGES</span><h3>Choose the access you need</h3></div>
            <small>{plans.length} active {plans.length === 1 ? "plan" : "plans"}</small>
          </div>
          {plans.length === 0 ? (
            <div className={styles.empty}><CreditCard size={24} /><strong>No published plans</strong><p>There are no enabled plans in the admin subscription catalogue yet.</p></div>
          ) : (
            <div className={styles.planGrid}>
              {plans.map((plan) => {
                const current = plan.id === currentPlanId;
                const features = [...new Set([...(plan.features ?? []), ...(plan.userModules ?? []).map(humanize)])].slice(0, 8);
                return (
                  <article key={plan.id} className={`${styles.planCard} ${plan.featured ? styles.featured : ""} ${current ? styles.currentCard : ""}`}>
                    {(plan.badgeText || plan.featured) && <span className={styles.planBadge}>{plan.badgeText || "RECOMMENDED"}</span>}
                    {current && <span className={styles.currentBadge}>CURRENT PLAN</span>}
                    <div className={styles.planTier}>{plan.customCategory || plan.tier.replace(/_/g, " ")}</div>
                    <h4>{plan.name}</h4>
                    <p className={styles.planDescription}>{plan.description || "A package configured for your Trader Bridge workspace."}</p>
                    <div className={styles.priceLine}>
                      <strong>{formatPrice(Number(plan.price) || 0, plan.currency)}</strong>
                      <span>/ {durationLabel(plan.durationDays)}</span>
                    </div>
                    {plan.compareAtPrice != null && plan.compareAtPrice > plan.price && <div className={styles.comparePrice}>Regular {formatPrice(plan.compareAtPrice, plan.currency)}</div>}
                    {plan.highlightText && <p className={styles.highlight}>{plan.highlightText}</p>}
                    <ul className={styles.featureList}>
                      {features.map((feature) => <li key={feature}><Check size={14} /> {feature}</li>)}
                      {plan.credits > 0 && <li><Check size={14} /> {plan.credits.toLocaleString()} wallet credits on activation</li>}
                      <li><Check size={14} /> {plan.aiAnalysesPerDay != null ? `${plan.aiAnalysesPerDay.toLocaleString()} AI analyses per day` : "Global daily AI request limit applies"}</li>
                      <li><Check size={14} /> {plan.aiTokensPerDay != null ? `${plan.aiTokensPerDay.toLocaleString()} AI tokens per day` : "Global daily token limit applies"}</li>
                      <li><Check size={14} /> {plan.aiTokensPerMonth != null ? `${plan.aiTokensPerMonth.toLocaleString()} AI tokens per month` : "Global monthly token limit applies"}</li>
                      {plan.aiMonthlyBudgetUsd != null && <li><Check size={14} /> ${plan.aiMonthlyBudgetUsd.toLocaleString()} AI budget / user / month</li>}
                      {plan.trialDays > 0 && <li><Check size={14} /> {plan.trialDays} day trial</li>}
                    </ul>
                    <button type="button" className={styles.chooseButton} disabled={current || plan.price <= 0} onClick={() => { setSelectedPlanId(plan.id); setSubmitError(""); setSubmitMessage(""); }}>
                      {current ? "Current plan" : plan.price <= 0 ? "Contact support" : plan.ctaLabel || "Choose plan"}
                      {!current && plan.price > 0 && <ArrowRight size={15} />}
                    </button>
                    {plan.fields?.length > 0 && <details className={styles.planDetails}><summary>Package details <ChevronRight size={14} /></summary>{plan.fields.map((field) => <p key={field.id}><strong>{field.label}:</strong> {field.value || field.options.join(", ")}</p>)}</details>}
                  </article>
                );
              })}
            </div>
          )}

          <section className={styles.creditPurchaseSection} id="wallet-credit-purchase">
            <div className={styles.sectionHeading}>
              <div><span>WALLET TOP-UP</span><h3>Buy wallet credits</h3></div>
              <small>Manual payment · Admin approval</small>
            </div>
            {creditTopup?.enabled ? (
              <div className={styles.creditPurchaseGrid}>
                <article className={styles.planCard}>
                  <span className={styles.creditPackBadge}>WALLET CREDIT PACK</span>
                  <div className={styles.planTier}>PAY-AS-YOU-GO AI BALANCE</div>
                  <h4>Wallet Credits</h4>
                  <p className={styles.planDescription}>Add credits to your existing Trader Bridge wallet. They can also fund additional AI usage after your subscription allowance is exhausted.</p>
                  <div className={styles.priceLine}><strong>{formatPrice(creditTopup.priceInr, "INR")}</strong><span>/ pack</span></div>
                  <ul className={styles.featureList}>
                    <li><Check size={14} /> {creditTopup.creditsPerPack.toLocaleString("en-IN")} wallet credits per pack</li>
                    <li><Check size={14} /> Current wallet balance: {(creditWallet?.balance ?? data?.wallet.balance ?? 0).toLocaleString("en-IN")} credits</li>
                    {creditTopup.autoTokenConversionEnabled
                      ? <li><Check size={14} /> {creditTopup.aiTokensPerCredit.toLocaleString("en-IN")} AI tokens per credit after plan limits</li>
                      : <li><Check size={14} /> Wallet-to-token conversion is currently disabled</li>}
                    <li><Check size={14} /> Manual payment verification before credits are allocated</li>
                  </ul>
                  <button type="button" className={styles.chooseButton} onClick={() => { setCreditSubmitError(""); setCreditSubmitMessage(""); setCreditCheckoutOpen(true); }}>
                    Buy wallet credits <ArrowRight size={15} />
                  </button>
                </article>
                <aside className={styles.creditWalletSummary}>
                  <span>YOUR WALLET</span>
                  <strong>{(creditWallet?.balance ?? data?.wallet.balance ?? 0).toLocaleString("en-IN")}</strong>
                  <small>{creditWallet?.currencyCode ?? data?.wallet.currencyCode ?? "INR"} credits available</small>
                  <div className={styles.creditSummaryDivider}/>
                  <span>AI TOKEN CONVERSION</span>
                  <strong className={styles.creditConversionValue}>{creditTopup.autoTokenConversionEnabled ? `1 : ${creditTopup.aiTokensPerCredit.toLocaleString("en-IN")}` : "OFF"}</strong>
                  <small>{creditTopup.autoTokenConversionEnabled ? "1 wallet credit converts to this many AI tokens after plan limits are consumed." : "Ask your administrator to enable automatic conversion."}</small>
                  {creditTopup.autoTokenConversionEnabled && <small className={styles.creditPackEstimate}>One pack = {(creditTopup.creditsPerPack * creditTopup.aiTokensPerCredit).toLocaleString("en-IN")} AI tokens at the configured rate.</small>}
                </aside>
              </div>
            ) : (
              <div className={styles.creditDisabledNotice}>Wallet-credit purchases are not currently enabled. Contact the Trader Bridge administrator for assistance.</div>
            )}
            {creditSubmitMessage && <div className={styles.successNotice} role="status"><Check size={16}/>{creditSubmitMessage}</div>}
            {creditTopup?.requests?.length ? (
              <div className={styles.creditRequestHistory}>
                <div className={styles.sectionHeading}><div><span>WALLET PAYMENT ACTIVITY</span><h3>Your credit purchase requests</h3></div><small>{creditTopup.requests.length} recent</small></div>
                <div className={styles.requestList}>
                  {creditTopup.requests.map((request) => (
                    <article className={styles.requestRow} key={request.id}>
                      <div className={styles.requestIcon}><WalletCards size={16}/></div>
                      <div className={styles.requestInfo}><strong>{request.credits.toLocaleString("en-IN")} wallet credits · {formatPrice(request.amount, request.currency || "INR")}</strong><small>{request.paymentMethod} · Ref {request.paymentReference} · {new Date(request.submittedAt).toLocaleString()}</small></div>
                      <span className={`${styles.statusBadge} ${statusTone(request.status)}`}>{prettyStatus(request.status)}</span>
                      {request.reviewNotes && <small className={styles.expiry}>Admin note: {request.reviewNotes}</small>}
                    </article>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {creditCheckoutOpen && creditTopup?.enabled && (
            <div className={styles.checkoutOverlay} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !creditSubmitting) setCreditCheckoutOpen(false); }}>
              <section className={styles.checkout} role="dialog" aria-modal="true" aria-labelledby="wallet-credit-checkout-title">
                <header className={styles.checkoutHeader}>
                  <div className={styles.checkoutHeaderCopy}><span><WalletCards size={13}/> WALLET CREDIT CHECKOUT</span><small>Choose your credit pack and submit manual payment details</small></div>
                  <button type="button" className={styles.closeCheckout} onClick={() => setCreditCheckoutOpen(false)} disabled={creditSubmitting} aria-label="Close wallet checkout"><X size={18}/></button>
                </header>
                <div className={styles.checkoutBody}>
                  <aside className={styles.planSummary}>
                    <div className={styles.summaryEyebrow}>YOUR SELECTED CREDIT PACK</div>
                    <div className={styles.summaryPlanType}>WALLET TOP-UP</div>
                    <h3 id="wallet-credit-checkout-title">Wallet Credits</h3>
                    <p className={styles.summaryDescription}>These credits are added to your wallet only after the Admin team verifies your payment.</p>
                    <div className={styles.summaryPriceBlock}>
                      <div className={styles.summaryPrice}>{formatPrice(creditPackPrice, "INR")}</div>
                      <span>{creditPackCredits.toLocaleString("en-IN")} wallet credits · {creditPackCount} pack{creditPackCount === 1 ? "" : "s"}</span>
                    </div>
                    <div className={styles.summaryFeaturesHeading}>HOW YOUR CREDITS WORK</div>
                    <ul className={styles.summaryFeatures}>
                      <li><Check size={14}/><span>Credits stay in your wallet until used.</span></li>
                      <li><Check size={14}/><span>Subscription daily and monthly quotas remain separate.</span></li>
                      <li><Check size={14}/><span>{creditTopup.autoTokenConversionEnabled ? `After plan limits, 1 credit converts to ${creditTopup.aiTokensPerCredit.toLocaleString("en-IN")} AI tokens.` : "Automatic AI token conversion is currently disabled."}</span></li>
                    </ul>
                  </aside>
                  <form className={styles.checkoutForm} onSubmit={submitWalletCreditPurchase}>
                    <div className={styles.formHeading}><div><span>MANUAL PAYMENT DETAILS</span><h4>Submit wallet-credit purchase</h4></div><div className={styles.formAmount}><strong>{formatPrice(creditPackPrice, "INR")}</strong><small>total</small></div></div>
                    <label className={styles.fieldLabel}>Credit pack quantity<select value={creditPackCount} onChange={(event) => setCreditPackCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} disabled={creditSubmitting}>{[1, 2, 5, 10, 20, 50, 100].map((count) => <option key={count} value={count}>{count} pack{count === 1 ? "" : "s"} · {(creditTopup.creditsPerPack * count).toLocaleString("en-IN")} credits</option>)}</select></label>
                    <div className={styles.paymentInstructions}><div className={styles.instructionsTitle}><CircleHelp size={16}/><strong>Admin payment instructions</strong></div><p className={styles.noticeText} style={{ whiteSpace: "pre-wrap" }}>{creditTopup.instructions || "Payment instructions have not been configured. Contact support."}</p></div>
                    <label className={styles.fieldLabel}>Payment method<select value={creditPaymentMethod} onChange={(event) => setCreditPaymentMethod(event.target.value as "CRYPTO" | "UPI" | "BANK" | "OTHER")} disabled={creditSubmitting}><option value="UPI">UPI transfer</option><option value="BANK">Bank transfer</option><option value="CRYPTO">Crypto transfer</option><option value="OTHER">Other manual payment</option></select></label>
                    <label className={styles.fieldLabel}>Transaction reference / UTR<input value={creditPaymentReference} onChange={(event) => setCreditPaymentReference(event.target.value)} minLength={3} maxLength={300} required disabled={creditSubmitting} placeholder="Enter UTR, transaction ID or payment reference"/></label>
                    <label className={styles.fieldLabel}>Payment receipt <span className={styles.optional}>(required · PNG, JPG or PDF up to 5 MB)</span><span className={styles.fileInput}><UploadCloud size={17}/><span>{creditPaymentProof?.name || "Choose payment proof"}</span><input type="file" accept="image/png,image/jpeg,application/pdf" required disabled={creditSubmitting} onChange={(event) => setCreditPaymentProof(event.target.files?.[0] ?? null)}/></span></label>
                    <label className={styles.fieldLabel}>Additional details <span className={styles.optional}>(optional)</span><textarea rows={3} maxLength={3000} value={creditPaymentNotes} onChange={(event) => setCreditPaymentNotes(event.target.value)} disabled={creditSubmitting} placeholder="Sender name, payment time or other notes"/></label>
                    {hasPendingCreditRequest && <div className={styles.noticeText}>You already have a wallet-credit request awaiting Admin review. Wait for the decision before submitting another request.</div>}
                    {creditSubmitError && <div className={styles.errorNotice} role="alert">{creditSubmitError}</div>}
                    <div className={styles.checkoutFooter}><p><Clock3 size={14}/> Credits are added only after manual payment verification and Admin approval.</p><button type="submit" className={styles.submitButton} disabled={creditSubmitting || hasPendingCreditRequest || !creditPaymentReference.trim() || !creditPaymentProof}>{creditSubmitting ? "Submitting request…" : hasPendingCreditRequest ? "Awaiting Admin review" : "Submit credit purchase request"}<ArrowRight size={16}/></button></div>
                  </form>
                </div>
              </section>
            </div>
          )}

          {selectedPlan && (
            <div
              className={styles.checkoutOverlay}
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !submitting) setSelectedPlanId("");
              }}
            >
              <section className={styles.checkout} role="dialog" aria-modal="true" aria-labelledby="subscription-checkout-title">
                <header className={styles.checkoutHeader}>
                  <div className={styles.checkoutHeaderCopy}>
                    <span><LockKeyhole size={13} /> SUBSCRIPTION CHECKOUT</span>
                    <small>Review your selected package and payment details</small>
                  </div>
                  <button type="button" className={styles.closeCheckout} onClick={() => setSelectedPlanId("")} disabled={submitting} aria-label="Close checkout">
                    <X size={18} />
                  </button>
                </header>

                <div className={styles.checkoutBody}>
                  <aside className={styles.planSummary}>
                    <div className={styles.summaryEyebrow}>YOUR SELECTED PACKAGE</div>
                    <div className={styles.summaryPlanType}>{selectedPlan.customCategory || humanize(selectedPlan.tier)}</div>
                    <h3 id="subscription-checkout-title">{selectedPlan.name}</h3>
                    <p className={styles.summaryDescription}>{selectedPlan.description || "A package configured for your Trader Bridge workspace."}</p>

                    <div className={styles.summaryPriceBlock}>
                      <div className={styles.summaryPrice}>{formatPrice(Number(selectedPlan.price) || 0, selectedPlan.currency)}</div>
                      <span>for {selectedPlan.durationDays} days · billed once</span>
                      {selectedPlan.compareAtPrice != null && selectedPlan.compareAtPrice > selectedPlan.price && (
                        <small>Regular price {formatPrice(selectedPlan.compareAtPrice, selectedPlan.currency)}</small>
                      )}
                    </div>

                    {selectedPlan.highlightText && <div className={styles.summaryHighlight}>{selectedPlan.highlightText}</div>}

                    <div className={styles.summaryFeaturesHeading}>WHAT'S INCLUDED</div>
                    <ul className={styles.summaryFeatures}>
                      {[...new Set([...(selectedPlan.features ?? []), ...(selectedPlan.userModules ?? []).map(humanize)])].map((feature) => (
                        <li key={feature}><Check size={14} /> <span>{feature}</span></li>
                      ))}
                      {selectedPlan.credits > 0 && <li><Check size={14} /><span>{selectedPlan.credits.toLocaleString()} wallet credits on activation</span></li>}
                      <li><Check size={14} /><span>{selectedPlan.aiAnalysesPerDay != null ? `${selectedPlan.aiAnalysesPerDay.toLocaleString()} AI analyses per day` : "Global daily AI request limit applies"}</span></li>
                      <li><Check size={14} /><span>{selectedPlan.aiTokensPerDay != null ? `${selectedPlan.aiTokensPerDay.toLocaleString()} AI tokens per day` : "Global daily token limit applies"}</span></li>
                      <li><Check size={14} /><span>{selectedPlan.aiTokensPerMonth != null ? `${selectedPlan.aiTokensPerMonth.toLocaleString()} AI tokens per month` : "Global monthly token limit applies"}</span></li>
                      {selectedPlan.aiMonthlyBudgetUsd != null && <li><Check size={14} /><span>${selectedPlan.aiMonthlyBudgetUsd.toLocaleString()} AI budget / user / month</span></li>}
                      {selectedPlan.trialDays > 0 && <li><Check size={14} /><span>{selectedPlan.trialDays} day trial</span></li>}
                    </ul>

                    {selectedPlan.fields?.length > 0 && (
                      <div className={styles.summaryDetails}>
                        <div className={styles.summaryFeaturesHeading}>PACKAGE DETAILS</div>
                        {selectedPlan.fields.map((field) => (
                          <div className={styles.summaryDetailRow} key={field.id}>
                            <span>{field.label}</span><strong>{field.value || field.options.join(", ") || "—"}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className={styles.summarySecure}><ShieldCheck size={15} /> Plan details are loaded from the admin catalogue.</div>
                  </aside>

                  <form className={styles.checkoutForm} onSubmit={submitPurchase}>
                    <div className={styles.formHeading}>
                      <div><span>PAYMENT DETAILS</span><h4>Submit your purchase request</h4></div>
                      <div className={styles.formAmount}><strong>{formatPrice(selectedPlan.price, selectedPlan.currency)}</strong><small>/{durationLabel(selectedPlan.durationDays)}</small></div>
                    </div>
                    {data.walletCheckoutEnabled && <div className={styles.walletCheckoutOption}>
                      <div className={styles.walletCheckoutHeader}>
                        <div><strong><Wallet size={15} /> Pay using Trader Bridge Wallet</strong><small>Balance: {data.wallet.balance.toLocaleString("en-IN")} credits · 1 credit = {data.wallet.currencyPerCredit} {data.wallet.currencyCode}</small></div>
                        {walletQuote !== null && <span>{walletQuote.toLocaleString("en-IN")} credits required</span>}
                      </div>
                      <button type="button" className={styles.walletCheckoutButton} onClick={() => void submitWalletPurchase()} disabled={walletPurchasing || !walletCanPay}>
                        {walletPurchasing ? "Processing wallet purchase…" : walletQuote === null ? "Wallet conversion unavailable" : data.wallet.status !== "ACTIVE" ? "Wallet suspended" : data.wallet.balance < walletQuote ? "Insufficient wallet credits" : `Pay ${walletQuote.toLocaleString("en-IN")} credits and activate plan`}
                        <ArrowRight size={15} />
                      </button>
                      <small className={styles.walletCheckoutNote}>The plan's included wallet reward credits are added after successful activation. Your wallet denomination is managed by the platform administrator.</small>
                    </div>}
                    <label className={styles.fieldLabel}>{data.walletCheckoutEnabled ? "Or choose an external payment method" : "Choose an external payment method"}<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}><option value="CRYPTO">Cryptocurrency</option><option value="UPI">UPI transfer</option><option value="BANK">Bank transfer</option><option value="OTHER">Other / support-assisted</option></select></label>
                    {paymentMethod === "CRYPTO" && (
                      <div className={styles.paymentInstructions}>
                        <div className={styles.instructionsTitle}><Wallet size={16} /><strong>Admin-configured receiving wallets</strong></div>
                        {paymentOptions.length ? paymentOptions.map((option) => (
                          <div key={option.id} className={`${styles.walletCard} ${walletId === option.id ? styles.walletSelected : ""}`}>
                            <label><input type="radio" name="wallet" value={option.id} checked={walletId === option.id} onChange={() => setWalletId(option.id)} /><span><strong>{option.name}</strong><small>{option.asset} · {option.network}</small></span></label>
                            <div className={styles.walletAddress}><code>{option.address}</code><button type="button" onClick={() => void copyValue(option.address, option.id)}><Copy size={13} />{copied === option.id ? "Copied" : "Copy"}</button></div>
                            {option.memo && <p>Memo / tag: <strong>{option.memo}</strong></p>}
                            {option.instructions && <p>{option.instructions}</p>}
                            <small>Minimum accepted amount: {option.minPaymentAmount} {option.asset} · Admin confirmation threshold: {option.minConfirmations}</small>
                          </div>
                        )) : <p className={styles.noticeText}>No enabled crypto wallets are configured. Contact support for an available payment method before transferring funds.</p>}
                      </div>
                    )}
                    {(paymentMethod === "BANK" || paymentMethod === "UPI" || paymentMethod === "OTHER") && (
                      <div className={styles.paymentInstructions}>
                        <div className={styles.instructionsTitle}><CircleHelp size={16} /><strong>Manual payment instructions</strong></div>
                        <p className={styles.noticeText}>Use the bank, UPI or other payment instructions supplied by the Trader Bridge support team. Enter the exact transaction reference below and attach your receipt. An administrator will verify the payment before activating the package.</p>
                      </div>
                    )}
                    <div className={styles.formGrid}>
                      <label className={styles.fieldLabel}>Transaction reference / TXID<input value={txid} onChange={(event) => setTxid(event.target.value)} minLength={3} maxLength={300} required placeholder="Enter your payment reference" /></label>
                      <label className={styles.fieldLabel}>Payment receipt <span className={styles.optional}>(optional · PNG, JPG or PDF up to 5 MB)</span><span className={styles.fileInput}><UploadCloud size={17} /><span>{proof?.name || "Choose payment proof"}</span><input type="file" accept="image/png,image/jpeg,application/pdf" onChange={(event) => { const f = event.target.files?.[0] ?? null; console.log("[checkout] file chosen:", f ? { name: f.name, type: f.type, size: f.size } : null); setProof(f); }} /></span></label>
                    </div>
                    <label className={styles.fieldLabel}>Additional details <span className={styles.optional}>(optional)</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={2500} placeholder="Payment account name, sender details or notes for the admin team" /></label>
                    {submitError && <div className={styles.errorNotice} role="alert">{submitError}</div>}
                    <div className={styles.checkoutFooter}>
                      <p><Clock3 size={14} /> Pending until an administrator verifies and approves payment.</p>
                      <button type="submit" className={styles.submitButton} disabled={submitting || (paymentMethod === "CRYPTO" && paymentOptions.length === 0)}>{submitting ? "Submitting…" : "Submit purchase request"}<ArrowRight size={16} /></button>
                    </div>
                  </form>
                </div>
              </section>
            </div>
          )}

          <section className={styles.requestsSection}>
            <div className={styles.sectionHeading}><div><span>PAYMENT ACTIVITY</span><h3>Your purchase requests</h3></div><small>Only visible to your account</small></div>
            {requests.length === 0 ? <div className={styles.emptyRequest}><FileCheck2 size={20} /><p>Your submitted payment requests will appear here.</p></div> : (
              <div className={styles.requestList}>
                {requests.map((request) => (
                  <article className={styles.requestRow} key={request.id}>
                    <div className={styles.requestIcon}><CreditCard size={17} /></div>
                    <div className={styles.requestInfo}><strong>{request.planName || plans.find((plan) => plan.id === request.planId)?.name || "Subscription plan"}</strong><small>{request.paymentMethod} · {request.txid} · {new Date(request.submittedAt).toLocaleString()}</small></div>
                    <strong className={styles.requestAmount}>{formatPrice(request.amount, request.currency)}</strong>
                    <span className={`${styles.statusBadge} ${statusTone(request.status)}`}>{prettyStatus(request.status)}</span>
                    {request.status === "APPROVED" && request.expiresAt && <small className={styles.expiry}>Active until {new Date(request.expiresAt).toLocaleDateString()}</small>}
                    {request.notes && <small className={styles.expiry}>{request.status === "PENDING" ? "Details: " : "Admin note: "}{request.notes}</small>}
                  </article>
                ))}
              </div>
            )}
            <div className={styles.refreshFootnote}><span>Once approved, your new package and unlocked modules appear after refreshing your session.</span><button type="button" onClick={() => window.location.reload()}>Refresh account access <RefreshCw size={13} /></button></div>
          </section>
        </>
      )}
    </div>
  );
}
