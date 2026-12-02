"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Activity, Banknote, CreditCard, RefreshCw, ShieldCheck, Sparkles, WalletCards } from "lucide-react";
import { useUserProfile } from "@/lib/use-user-profile";
import { getUserCreditsOverview, submitManualWalletCreditTopup, type UserCreditsOverview } from "@/services/credits";
import "../credits-usage/credits-usage-live.css";

function effectivePlanName(value?: string | null) {
  const normalized = value?.trim();
  if (!normalized || /^(none|null|undefined|no plan)$/i.test(normalized)) return "Free";
  return normalized.replace(/\s+plan$/i, "");
}
const fmt = (value: number) => Math.max(0, Number(value) || 0).toLocaleString("en-IN");
const dateTime = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export function CreditsUsagePage({ children: _children }: { children?: ReactNode }) {
  const { profile, loading: profileLoading, error: profileError, refreshProfile } = useUserProfile();
  const [snapshot, setSnapshot] = useState<UserCreditsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [packCount, setPackCount] = useState(1);
  const [purchasingCredits, setPurchasingCredits] = useState(false);
  const [purchaseMessage, setPurchaseMessage] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CRYPTO" | "UPI" | "BANK" | "OTHER">("UPI");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [paymentProof, setPaymentProof] = useState<File | null>(null);
  const planName = effectivePlanName(profile?.planLabel);
  const isFree = planName.toLowerCase() === "free";

  const refresh = useCallback(async () => {
    setError("");
    setRefreshing(true);
    try {
      const [next] = await Promise.all([getUserCreditsOverview(), refreshProfile().catch(() => null)]);
      setSnapshot(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your credit wallet.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshProfile]);

  useEffect(() => { void refresh(); }, [refresh]);

  const wallet = snapshot?.wallet;
  const ai = snapshot?.ai;
  const credits = wallet?.balance ?? Math.max(0, Number(profile?.credits) || 0);
  const daily = ai?.daily;
  const tokenWallet = snapshot?.purchasedAiTokens;
  const walletTopup = snapshot?.walletCreditTopup;
  const walletTopupPrice = (walletTopup?.priceInr ?? 0) * packCount;
  const walletTopupCredits = (walletTopup?.creditsPerPack ?? 0) * packCount;
  const hasPendingWalletRequest = Boolean(walletTopup?.requests?.some((request) => request.status === "PENDING"));

  const buyWalletCredits = async () => {
    if (!walletTopup?.enabled || purchasingCredits) return;
    if (!paymentReference.trim() || paymentReference.trim().length < 3) { setPurchaseMessage("Enter the payment transaction/reference ID."); return; }
    if (!paymentProof) { setPurchaseMessage("Upload your payment receipt (PNG, JPG or PDF)."); return; }
    setPurchaseMessage("");
    setPurchasingCredits(true);
    try {
      const idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `tb-manual-topup-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await submitManualWalletCreditTopup({
        packCount, paymentMethod, paymentReference: paymentReference.trim(),
        notes: paymentNotes.trim(), idempotencyKey, proof: paymentProof
      });
      setPurchaseMessage("Your wallet-credit request has been submitted. Wallet credits will be added only after Admin verifies your payment reference and receipt.");
      setPaymentReference(""); setPaymentNotes(""); setPaymentProof(null);
      await refresh();
    } catch (purchaseError) {
      setPurchaseMessage(purchaseError instanceof Error ? purchaseError.message : "Unable to submit the manual wallet-credit purchase request.");
    } finally {
      setPurchasingCredits(false);
    }
  };

  return (
    <section className="dashboard-module-page dashboard-module-credits-usage" data-dashboard-page="Credits & Usage">
      <div className="panel tool-panel credits-usage-live">
        <div className="panel-heading credits-usage-heading">
          <div>
            <p className="workspace-greeting">TRADER BRIDGE / ACCOUNT</p>
            <h3><WalletCards size={17} /> Credits &amp; Usage</h3>
          </div>
          <button type="button" className="button button-secondary button-small" onClick={() => void refresh()} disabled={refreshing || profileLoading}>
            <RefreshCw size={14} className={refreshing ? "credits-usage-spinning" : ""} /> Refresh account
          </button>
        </div>

        {loading && !snapshot ? (
          <div className="credits-usage-state" role="status">Loading your wallet and AI usage…</div>
        ) : error && !snapshot ? (
          <div className="credits-usage-state credits-usage-error" role="alert">
            <strong>Credit information is unavailable.</strong><span>{error}</span>
            <button type="button" className="button button-secondary button-small" onClick={() => void refresh()}>Try again</button>
          </div>
        ) : snapshot ? (
          <>
            <div className="credits-usage-grid">
              <article className="credits-usage-card">
                <span><CreditCard size={15} /> Current plan</span>
                <strong>{planName}</strong>
                <small>{isFree ? "Default Free account" : "Your active subscription package"}</small>
              </article>
              <article className="credits-usage-card">
                <span><WalletCards size={15} /> Available credits</span>
                <strong>{fmt(credits)}</strong>
                <small>{wallet?.status === "SUSPENDED" ? "Wallet suspended — contact support" : `Live wallet · ${wallet?.currencyCode ?? "INR"} ${Number(wallet?.monetaryValue ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} value`}</small>
                <small>1 credit = {wallet?.currencyPerCredit ?? 1} {wallet?.currencyCode ?? "INR"}</small>
              </article>
              <article className="credits-usage-card">
                <span><ShieldCheck size={15} /> Account status</span>
                <strong>{profile?.status || "Unknown"}</strong>
                <small>{profile?.emailVerified ? "Email verified" : "Email verification pending"}</small>
              </article>
            </div>

            <div className="credits-usage-section">
              <div className="credits-usage-section-heading"><h4><Activity size={16}/> AI usage today</h4><span>{daily?.limit == null ? "No plan cap" : `${fmt(daily.used)} / ${fmt(daily.limit)} analyses`}</span></div>
              <div className="credits-usage-grid">
                <article className="credits-usage-card"><span>Analyses used</span><strong>{fmt(daily?.used ?? 0)}</strong><small>{daily?.remaining == null ? "Allowance is not capped by a plan" : `${fmt(daily.remaining)} remaining today`}</small></article>
                <article className="credits-usage-card"><span>Tokens today</span><strong>{fmt((daily?.inputTokens ?? 0) + (daily?.outputTokens ?? 0))}</strong><small>{fmt(daily?.inputTokens ?? 0)} input · {fmt(daily?.outputTokens ?? 0)} output</small></article>
                <article className="credits-usage-card"><span>All-time AI requests</span><strong>{fmt(ai?.allTime.requests ?? 0)}</strong><small>{fmt(ai?.allTime.successful ?? 0)} successful · {fmt(ai?.allTime.failed ?? 0)} failed</small></article>
              </div>
              {daily?.limit != null && <div className="credits-usage-progress" role="progressbar" aria-label="Daily AI analysis usage" aria-valuemin={0} aria-valuemax={daily.limit} aria-valuenow={Math.min(daily.used, daily.limit)}><span style={{ width: `${daily.limit > 0 ? Math.min(100, (daily.used / daily.limit) * 100) : 0}%` }}/></div>}
              <p className="credits-usage-stale">Daily allowance resets {daily?.resetsAt ? dateTime(daily.resetsAt) : "at midnight UTC"}.</p>
            </div>

            {(walletTopup?.enabled || (walletTopup?.requests?.length ?? 0) > 0 || (tokenWallet?.balance ?? 0) > 0) && walletTopup && (
              <div className="credits-usage-section" id="wallet-credit-topup">
                <div className="credits-usage-section-heading">
                  <h4><WalletCards size={16}/> Wallet credits &amp; AI conversion</h4>
                  <span>{walletTopup.enabled ? "Manual payment review" : "Wallet purchases disabled"}</span>
                </div>
                <div className="credits-usage-grid">
                  <article className="credits-usage-card"><span>Available wallet credits</span><strong>{fmt(wallet?.balance ?? 0)}</strong><small>{wallet?.currencyCode ?? "INR"} wallet balance</small></article>
                  <article className="credits-usage-card"><span>AI tokens converted / unused</span><strong>{fmt(tokenWallet?.balance ?? 0)}</strong><small>Separate AI overage reserve</small></article>
                  <article className="credits-usage-card"><span>Automatic conversion</span><strong>{walletTopup.autoTokenConversionEnabled ? `1 credit → ${fmt(walletTopup.aiTokensPerCredit)} tokens` : "Disabled"}</strong><small>Only after plan daily/monthly token limits are consumed</small></article>
                </div>
                {walletTopup.enabled && <div className="credits-usage-policy">
                  <span className="credits-usage-policy-icon"><Banknote size={18}/></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>Buy wallet credits · Manual payment approval</strong>
                    <p>Admin price: {fmt(walletTopup.creditsPerPack)} wallet credits for ₹{fmt(walletTopup.priceInr)} per pack. Your wallet is credited only after Admin verifies your payment reference and receipt.</p>
                    {walletTopup.instructions && <div style={{ whiteSpace: "pre-wrap", border: "1px solid var(--line, #ddd)", borderRadius: 10, padding: 12, marginTop: 10 }}><strong>Payment instructions</strong><p>{walletTopup.instructions}</p></div>}
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 12 }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span>Pack quantity</span>
                        <select aria-label="Wallet credit pack quantity" value={packCount} onChange={(event) => setPackCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} disabled={purchasingCredits}>
                          {[1, 2, 5, 10, 20, 50, 100].map((count) => <option key={count} value={count}>{count} pack{count === 1 ? "" : "s"}</option>)}
                        </select>
                      </label>
                      <strong>{fmt(walletTopupCredits)} wallet credits · ₹{fmt(walletTopupPrice)}</strong>
                    </div>
                    <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                      <label style={{ display: "grid", gap: 5 }}><span>Payment method</span><select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value as "CRYPTO" | "UPI" | "BANK" | "OTHER")} disabled={purchasingCredits}><option value="UPI">UPI</option><option value="BANK">Bank transfer</option><option value="CRYPTO">Crypto transfer</option><option value="OTHER">Other manual payment</option></select></label>
                      <label style={{ display: "grid", gap: 5 }}><span>Transaction / payment reference</span><input value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} maxLength={300} placeholder="Enter UTR, UPI reference or transaction ID" disabled={purchasingCredits}/></label>
                      <label style={{ display: "grid", gap: 5 }}><span>Payment receipt (PNG, JPG or PDF, max 5 MB)</span><input type="file" accept="image/png,image/jpeg,application/pdf" onChange={e=>setPaymentProof(e.target.files?.[0]??null)} disabled={purchasingCredits}/></label>
                      <label style={{ display: "grid", gap: 5 }}><span>Additional note (optional)</span><textarea rows={2} maxLength={3000} value={paymentNotes} onChange={e=>setPaymentNotes(e.target.value)} placeholder="Any details Admin should know" disabled={purchasingCredits}/></label>
                      <button type="button" className="button button-primary button-small" onClick={() => void buyWalletCredits()} disabled={purchasingCredits || hasPendingWalletRequest || !paymentReference.trim() || !paymentProof}>
                        <Banknote size={14}/>{purchasingCredits ? "Submitting request…" : hasPendingWalletRequest ? "Request awaiting Admin review" : "Submit wallet-credit purchase for approval"}
                      </button>
                    </div>
                    {hasPendingWalletRequest && <p className="credits-usage-stale">You already have a pending wallet-credit purchase. Wait for the Admin decision before submitting another one.</p>}
                    {purchaseMessage && <p className="credits-usage-stale" role="status">{purchaseMessage}</p>}
                  </div>
                </div>}
                <div className="credits-usage-section">
                  <div className="credits-usage-section-heading"><h4>Wallet credit purchase requests</h4><span>{walletTopup.requests.length} recent</span></div>
                  {walletTopup.requests.length ? <div className="credits-usage-ledger">{walletTopup.requests.map(request=>(
                    <article className="credits-usage-transaction" key={request.id}>
                      <span className="credits-usage-transaction-icon"><Banknote size={15}/></span>
                      <div className="credits-usage-transaction-copy"><strong>{fmt(request.credits)} wallet credits · ₹{fmt(request.amount)} · {request.status}</strong><small>{request.paymentMethod} · Ref {request.paymentReference} · {dateTime(request.submittedAt)}{request.reviewNotes?` · ${request.reviewNotes}`:""}</small></div>
                    </article>
                  ))}</div> : <div className="credits-usage-state">No wallet-credit purchase requests submitted yet.</div>}
                </div>
              </div>
            )}

            <div className="credits-usage-policy">
              <span className="credits-usage-policy-icon"><Sparkles size={18} /></span>
              <div>
                <strong>{walletTopup?.autoTokenConversionEnabled ? `After your plan token limit: 1 wallet credit = ${fmt(walletTopup.aiTokensPerCredit)} AI tokens` : ai?.creditPricingMode === "PER_TOKEN" ? (ai.aiTokensPerCredit === 1 ? "1 AI token = 1 wallet credit" : `1 wallet credit = ${fmt(ai.aiTokensPerCredit)} AI tokens`) : ai?.creditPricingMode === "PER_REQUEST" ? `${ai.creditCostPerRequest} wallet credits per successful AI response` : "AI access follows your subscription allowance"}</strong>
                <p>{walletTopup?.autoTokenConversionEnabled
                  ? "After the subscription daily/monthly token allowance is consumed, the backend converts only the wallet credits needed for AI overage using the Admin rate. Failed provider calls are not charged."
                  : ai?.creditPricingMode === "PER_TOKEN"
                    ? "Wallet credits are calculated from actual provider input and output tokens, rounded up to a whole credit. Failed provider calls are not charged."
                    : ai?.creditPricingMode === "PER_REQUEST"
                      ? "A fixed wallet credit charge is applied only after Trader World AI returns a successful response. Failed provider calls are not charged."
                      : "Your AI requests are currently governed by your subscription and platform usage limits. Automatic wallet-credit conversion is disabled."}</p>
              </div>
            </div>

            <div className="credits-usage-section">
              <div className="credits-usage-section-heading"><h4>Monthly AI usage</h4><span>{fmt(ai?.monthly.requests ?? 0)} requests</span></div>
              <div className="credits-usage-grid">
                <article className="credits-usage-card"><span>Input tokens</span><strong>{fmt(ai?.monthly.inputTokens ?? 0)}</strong></article>
                <article className="credits-usage-card"><span>Output tokens</span><strong>{fmt(ai?.monthly.outputTokens ?? 0)}</strong></article>
                <article className="credits-usage-card"><span>Estimated provider cost</span><strong>${(ai?.monthly.estimatedCostUsd ?? 0).toFixed(4)}</strong><small>Platform estimate, not a user charge</small></article>
              </div>
            </div>

            <div className="credits-usage-section">
              <div className="credits-usage-section-heading"><h4>Recent credit transactions</h4><span>{snapshot.transactions.length} latest</span></div>
              {snapshot.transactions.length ? <div className="credits-usage-ledger">{snapshot.transactions.map((item) => (
                <article className="credits-usage-transaction" key={item.id}>
                  <span className={`credits-usage-transaction-icon ${item.amount >= 0 ? "is-positive" : "is-negative"}`}>{item.amount >= 0 ? <ArrowDownLeft size={15}/> : <ArrowUpRight size={15}/>}</span>
                  <div className="credits-usage-transaction-copy"><strong>{item.type.replaceAll("_", " ")}</strong><small>{item.reason} · {item.currencyCode ?? wallet?.currencyCode ?? "INR"} credit units · {dateTime(item.createdAt)}</small></div>
                  <div className={`credits-usage-transaction-amount ${item.amount >= 0 ? "is-positive" : "is-negative"}`}>{item.amount > 0 ? "+" : ""}{fmt(item.amount)}<small>Balance: {fmt(item.balanceAfter)}</small></div>
                </article>
              ))}</div> : <div className="credits-usage-state">No credit transactions yet. Your approved credit allocations and future AI charges will appear here.</div>}
            </div>

            <div className="credits-usage-footer">
              <span>Wallet and AI usage are loaded from your signed-in account.</span>
              <a className="button button-primary button-small" href="/pricing">Explore plans <Sparkles size={14}/></a>
            </div>
            {(error || profileError) && <p className="credits-usage-stale" role="status">Some account data could not refresh. Showing the last successful response.</p>}
          </>
        ) : (
          <div className="credits-usage-state">Sign in to view your plan and account credits.</div>
        )}
      </div>
    </section>
  );
}
