"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Activity, Banknote, CreditCard, RefreshCw, ShieldCheck, Sparkles, WalletCards, ArrowRightLeft, Coins } from "lucide-react";
import { useUserProfile } from "@/lib/use-user-profile";
import { getUserCreditsOverview, submitManualWalletCreditTopup, convertWalletCreditsToAiTokens, type UserCreditsOverview } from "@/services/credits";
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
  const [creditsToConvert, setCreditsToConvert] = useState(1);
  const [convertingCredits, setConvertingCredits] = useState(false);
  const [conversionMessage, setConversionMessage] = useState("");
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
  const tokensPerCredit = walletTopup?.autoTokenConversionEnabled ? walletTopup.aiTokensPerCredit : 0;
  const packTokenCapacity = walletTopupCredits * tokensPerCredit;
  const currentWalletTokenCapacity = credits * tokensPerCredit;
  const safeCreditsToConvert = Math.max(0, Math.min(credits, Math.floor(Number(creditsToConvert) || 0)));
  const conversionTokenEstimate = safeCreditsToConvert * tokensPerCredit;
  const canConvertWalletCredits = Boolean(walletTopup?.autoTokenConversionEnabled && wallet?.status !== "SUSPENDED" && credits > 0);
  const hasPendingWalletRequest = Boolean(walletTopup?.requests?.some((request) => request.status === "PENDING"));

  const convertCreditsToTokens = async () => {
    if (convertingCredits || !canConvertWalletCredits) return;
    const amount = Number(creditsToConvert);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > credits) {
      setConversionMessage(`Enter a whole credit amount between 1 and ${fmt(credits)}.`);
      return;
    }
    setConvertingCredits(true);
    setConversionMessage("");
    try {
      const idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `tb-wallet-convert-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await convertWalletCreditsToAiTokens({ credits: amount, idempotencyKey });
      setConversionMessage(`${fmt(result.creditsConverted)} credits converted into ${fmt(result.tokensAdded)} AI tokens. Your personal reserve now contains ${fmt(result.aiTokenBalance)} tokens.`);
      setCreditsToConvert(1);
      await refresh();
    } catch (conversionError) {
      setConversionMessage(conversionError instanceof Error ? conversionError.message : "Unable to convert wallet credits.");
    } finally {
      setConvertingCredits(false);
    }
  };

  const buyWalletCredits = async () => {
    if (!walletTopup?.enabled || purchasingCredits) return;
    if (!paymentReference.trim() || paymentReference.trim().length < 3) { setPurchaseMessage("Enter the payment transaction/reference ID."); return; }
    if (!paymentProof) { setPurchaseMessage("Upload your payment receipt (PNG, JPG or PDF)."); return; }
    if (paymentProof.size > 5 * 1024 * 1024) { setPurchaseMessage("Your payment receipt must be 5 MB or smaller."); return; }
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
                <article className="credits-usage-card"><span>Tokens today</span><strong>{fmt((daily?.inputTokens ?? 0) + (daily?.outputTokens ?? 0))}</strong><small>{fmt(daily?.inputTokens ?? 0)} input · {fmt(daily?.outputTokens ?? 0)} output</small><small className="credits-usage-extra-today">Extra reserve used today: {fmt(tokenWallet?.dailyUsed ?? 0)} tokens</small></article>
                <article className="credits-usage-card"><span>All-time AI requests</span><strong>{fmt(ai?.allTime.requests ?? 0)}</strong><small>{fmt(ai?.allTime.successful ?? 0)} successful · {fmt(ai?.allTime.failed ?? 0)} failed</small></article>
              </div>
              {daily?.limit != null && <div className="credits-usage-progress" role="progressbar" aria-label="Daily AI analysis usage" aria-valuemin={0} aria-valuemax={daily.limit} aria-valuenow={Math.min(daily.used, daily.limit)}><span style={{ width: `${daily.limit > 0 ? Math.min(100, (daily.used / daily.limit) * 100) : 0}%` }}/></div>}
              <p className="credits-usage-stale">Daily allowance resets {daily?.resetsAt ? dateTime(daily.resetsAt) : "at midnight UTC"}.</p>
            </div>

            {(walletTopup?.enabled || walletTopup?.autoTokenConversionEnabled && credits > 0 || (walletTopup?.requests?.length ?? 0) > 0 || (tokenWallet?.balance ?? 0) > 0) && walletTopup && (
              <div className="credits-usage-section" id="wallet-credit-topup">
                <div className="credits-usage-section-heading">
                  <h4><WalletCards size={16}/> Wallet credits &amp; AI conversion</h4>
                  <span>{walletTopup.enabled ? "Manual payment review" : "Wallet purchases disabled"}</span>
                </div>
                <div className="credits-usage-grid">
                  <article className="credits-usage-card"><span>Available wallet credits</span><strong>{fmt(wallet?.balance ?? 0)}</strong><small>{wallet?.currencyCode ?? "INR"} wallet balance · {wallet?.status === "SUSPENDED" ? "Suspended" : "Available"}</small></article>
                  <article className="credits-usage-card"><span>Extra AI token reserve</span><strong>{fmt(tokenWallet?.balance ?? 0)}</strong><small>Converted tokens still available to use</small></article>
                  <article className="credits-usage-card"><span>Automatic conversion</span><strong>{walletTopup.autoTokenConversionEnabled ? `1 credit → ${fmt(walletTopup.aiTokensPerCredit)} tokens` : "Disabled"}</strong><small>{walletTopup.autoTokenConversionEnabled ? `Your current credits can fund up to ${fmt(currentWalletTokenCapacity)} extra tokens. Convert now or let eligible overage use the automatic fallback.` : "Ask Admin to enable wallet-to-token conversion."}</small></article>
                </div>
                {walletTopup.autoTokenConversionEnabled && <section className="credits-usage-convert-panel" aria-label="Convert wallet credits to AI tokens">
                  <div className="credits-usage-convert-copy">
                    <span className="credits-usage-convert-icon"><ArrowRightLeft size={17}/></span>
                    <div><strong>Convert wallet credits to AI tokens</strong><p>Choose how many of your available credits to convert. The current Admin rate is applied, and the resulting tokens are stored in your personal AI reserve.</p></div>
                  </div>
                  <div className="credits-usage-convert-controls">
                    <label className="credits-usage-field"><span>Wallet credits to convert</span><input className="credits-usage-control" type="number" min={1} max={credits} step={1} inputMode="numeric" value={creditsToConvert} onChange={event => setCreditsToConvert(Math.max(0, Math.floor(Number(event.target.value) || 0)))} disabled={convertingCredits || credits < 1}/></label>
                    <div className="credits-usage-convert-estimate"><span>You will receive</span><strong><Coins size={16}/> {fmt(conversionTokenEstimate)} AI tokens</strong><small>{fmt(safeCreditsToConvert)} credits × {fmt(tokensPerCredit)} tokens per credit</small></div>
                    <div className="credits-usage-convert-actions"><button type="button" className="credits-usage-convert-all" onClick={() => setCreditsToConvert(credits)} disabled={convertingCredits || credits < 1}>Use all credits</button><button type="button" className="credits-usage-convert-button" onClick={() => void convertCreditsToTokens()} disabled={!canConvertWalletCredits || convertingCredits || safeCreditsToConvert < 1 || safeCreditsToConvert > credits}>{convertingCredits ? "Converting…" : "Convert credits to AI tokens"}<ArrowRightLeft size={15}/></button></div>
                  </div>
                  {conversionMessage && <p className="credits-usage-conversion-message" role="status">{conversionMessage}</p>}
                  <small className="credits-usage-convert-footnote">Converted tokens are stored separately for this user and are used only after eligible subscription token allowances are exhausted. Conversion is recorded in your wallet transaction history.</small>
                </section>}
                {walletTopup.enabled && <section className="credits-usage-purchase">
                  <div className="credits-usage-purchase-heading">
                    <span className="credits-usage-purchase-icon"><Banknote size={18}/></span>
                    <div><strong>Buy wallet credits · Manual payment approval</strong><p>Admin price: {fmt(walletTopup.creditsPerPack)} wallet credits for ₹{fmt(walletTopup.priceInr)} per pack. Credits are added only after Admin verifies your payment reference and receipt.</p></div>
                  </div>
                  {walletTopup.instructions && <div className="credits-usage-payment-instructions"><strong>Payment instructions</strong><p>{walletTopup.instructions}</p></div>}
                  <div className="credits-usage-pack-row">
                    <label className="credits-usage-field"><span>Pack quantity</span><select className="credits-usage-control" aria-label="Wallet credit pack quantity" value={packCount} onChange={(event) => setPackCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} disabled={purchasingCredits}>
                      {[1, 2, 5, 10, 20, 50, 100].map((count) => <option key={count} value={count}>{count} pack{count === 1 ? "" : "s"}</option>)}
                    </select></label>
                    <div className="credits-usage-pack-total"><span>Purchase total</span><strong>{fmt(walletTopupCredits)} credits · ₹{fmt(walletTopupPrice)}</strong>
                      {walletTopup.autoTokenConversionEnabled && <small>Can fund up to {fmt(packTokenCapacity)} extra AI tokens after your subscription allowance is used.</small>}
                    </div>
                  </div>
                  <div className="credits-usage-purchase-fields">
                    <label className="credits-usage-field"><span>Payment method</span><select className="credits-usage-control" value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value as "CRYPTO" | "UPI" | "BANK" | "OTHER")} disabled={purchasingCredits}><option value="UPI">UPI transfer</option><option value="BANK">Bank transfer</option><option value="CRYPTO">Crypto transfer</option><option value="OTHER">Other manual payment</option></select></label>
                    <label className="credits-usage-field"><span>Transaction / payment reference</span><input className="credits-usage-control" value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} maxLength={300} placeholder="Enter UTR, UPI reference or transaction ID" disabled={purchasingCredits}/></label>
                    <label className="credits-usage-field credits-usage-proof-field"><span>Payment receipt <small>PNG, JPG or PDF · maximum 5 MB</small></span><input className="credits-usage-file-control" type="file" accept="image/png,image/jpeg,application/pdf" onChange={e=>setPaymentProof(e.target.files?.[0]??null)} disabled={purchasingCredits}/></label>
                    <label className="credits-usage-field credits-usage-notes-field"><span>Additional note <small>Optional</small></span><textarea className="credits-usage-control" rows={2} maxLength={3000} value={paymentNotes} onChange={e=>setPaymentNotes(e.target.value)} placeholder="Any details Admin should know" disabled={purchasingCredits}/></label>
                  </div>
                  <div className="credits-usage-purchase-actions">
                    <button type="button" className="button button-primary button-small credits-usage-submit" onClick={() => void buyWalletCredits()} disabled={purchasingCredits || hasPendingWalletRequest || !paymentReference.trim() || !paymentProof}>
                      <Banknote size={14}/>{purchasingCredits ? "Submitting request…" : hasPendingWalletRequest ? "Request awaiting Admin review" : "Submit wallet-credit purchase for approval"}
                    </button>
                    {hasPendingWalletRequest && <p className="credits-usage-pending-note">You already have a pending wallet-credit purchase. Wait for the Admin decision before submitting another one.</p>}
                    {purchaseMessage && <p className="credits-usage-purchase-message" role="status">{purchaseMessage}</p>}
                  </div>
                </section>}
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

            <div className="credits-usage-policy credits-usage-conversion-explainer">
              <span className="credits-usage-policy-icon"><Sparkles size={18} /></span>
              <div>
                <strong>{walletTopup?.autoTokenConversionEnabled ? `Automatic conversion · 1 wallet credit = ${fmt(walletTopup.aiTokensPerCredit)} AI tokens` : ai?.creditPricingMode === "PER_TOKEN" ? (ai.aiTokensPerCredit === 1 ? "1 AI token = 1 wallet credit" : `1 wallet credit = ${fmt(ai.aiTokensPerCredit)} AI tokens`) : ai?.creditPricingMode === "PER_REQUEST" ? `${ai.creditCostPerRequest} wallet credits per successful AI response` : "AI access follows your subscription allowance"}</strong>
                <p>{walletTopup?.autoTokenConversionEnabled
                  ? "You do not need to press a Convert button. Your subscription allowance is used first. When the daily or monthly plan token limit is exhausted and an AI request needs extra tokens, the system automatically deducts only the required whole wallet credits and adds the matching tokens to your separate reserve. Any unused converted tokens stay in that reserve. Buying or receiving credits does not convert them immediately."
                  : ai?.creditPricingMode === "PER_TOKEN"
                    ? "Wallet credits are calculated from actual provider input and output tokens, rounded up to a whole credit. Failed provider calls are not charged."
                    : ai?.creditPricingMode === "PER_REQUEST"
                      ? "A fixed wallet credit charge is applied only after Trader World AI returns a successful response. Failed provider calls are not charged."
                      : "Your AI requests are currently governed by your subscription and platform usage limits. Automatic wallet-credit conversion is disabled."}</p>
                {walletTopup?.autoTokenConversionEnabled && <div className="credits-usage-conversion-example"><span>Example at the current Admin rate</span><strong>1 credit = {fmt(walletTopup.aiTokensPerCredit)} tokens</strong><small>Your current {fmt(credits)} credits can fund up to {fmt(currentWalletTokenCapacity)} extra tokens. This is a capacity estimate; credits are deducted gradually when extra AI usage is needed.</small></div>}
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
