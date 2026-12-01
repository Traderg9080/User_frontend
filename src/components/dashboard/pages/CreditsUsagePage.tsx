"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Activity, CreditCard, RefreshCw, ShieldCheck, Sparkles, WalletCards } from "lucide-react";
import { useUserProfile } from "@/lib/use-user-profile";
import { getUserCreditsOverview, type UserCreditsOverview } from "@/services/credits";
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
                <small>{wallet?.status === "SUSPENDED" ? "Wallet suspended — contact support" : "Live balance from your credit wallet"}</small>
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

            <div className="credits-usage-policy">
              <span className="credits-usage-policy-icon"><Sparkles size={18} /></span>
              <div>
                <strong>{ai?.creditCostPerRequest ? `${ai.creditCostPerRequest} credit${ai.creditCostPerRequest === 1 ? "" : "s"} per successful AI response` : "AI access follows your subscription allowance"}</strong>
                <p>{ai?.creditCostPerRequest
                  ? "A credit is deducted only after Trader World AI returns a successful response. Failed provider calls are not charged."
                  : "Your AI requests are currently governed by your subscription and platform usage limits. No wallet credits are deducted per response."}</p>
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
                  <div className="credits-usage-transaction-copy"><strong>{item.type.replaceAll("_", " ")}</strong><small>{item.reason} · {dateTime(item.createdAt)}</small></div>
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
