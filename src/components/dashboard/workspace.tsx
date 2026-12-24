"use client";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback, useMemo, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  ChartNoAxesCombined,
  Calculator,
  ShieldCheck,
  ClipboardCheck,
  Building2,
  Newspaper,
  CalendarDays,
  Landmark,
  FileSearch,
  WalletCards,
  CreditCard,
  Users,
  Vote,
  BookMarked,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  Trash2,
  X,
  IdCard,
  LockKeyhole,
  Pencil,
  Save,
  BadgeCheck,
  CalendarClock,
  Shield,
  CircleUserRound,
  Pin,
  PinOff,
} from "lucide-react";
import { insightPrompts, markets } from "@/data";
import { askTraderWorld, imageAsDataUrl, AssistantQuotaError, AssistantTokenLimitError, type AiUsageSnapshot } from "@/services/assistant";
import { ToolLibrary } from "@/components/tool-library";
import { FinanceOverview } from "./finance-overview";
import { DashboardAmbient } from "./dashboard-ambient";
import { consumePendingChart } from "@/lib/pending-chart";
import { useWorkspace } from "@/lib/use-workspace";
import { useUserProfile } from "@/lib/use-user-profile";
import { UserProfileModal } from "@/components/profile/user-profile-modal";
import { PlanSelectionModal } from "@/components/dashboard/plan-selection-modal";
import { TraderPassportPanel } from "@/components/dashboard/trader-passport/trader-passport-panel";
import { useDashboardNavigationStore } from "@/store/dashboard-navigation.store";
import { Coin, Modal } from "../ui";
import { formatPrice, PriceChart } from "../price-chart";
import { SidebarCollapseButton, WorkspaceSidebar, workspaceNav, categoryForTab, sidebarCategories, type SidebarCategory } from "./sidebar/workspace-sidebar";
import { WorkspaceSubnav } from "./sidebar/workspace-subnav";
import { AssistantThinking, ChatMarkdown, CopyButton, TypedMarkdown } from "./chat-markdown";
import { AssistantContextBar, type ContextKey } from "./assistant-context";
import { getMyPassport } from "@/services/trader-passport";
import { SubscriptionCenter } from "@/components/dashboard/subscriptions/subscription-center";
import { SupportCenter } from "@/components/dashboard/support/SupportCenter";

import { DashboardPageRenderer } from "./pages/dashboard-page-renderer";
import { SignalAnalysisPage } from "./signal-analysis-page";
import BrokerComparisonLive from "./broker-comparison/broker-comparison-live";
import PropFirmComparisonLive from "./prop-firm-comparison/prop-firm-comparison-live";
import { DashboardModuleCard } from "./navigation/dashboard-module-card";
import { DashboardQuickLink } from "./navigation/dashboard-quick-link";
import { LiveWatchlist } from "./live-watchlist";
import { LiveNews } from "./live-news";
import { LiveCalendar } from "./live-calendar";
import { Calculators, RiskPlanner } from "./analysis-calc";
import { PreTradeChecklist, AccountAuditor, ChartAndStrategyAi } from "./analysis-trade";
import { WhyMarketMoving, CentralBankIntelligence, NewsImpactAnalyzer, DailyMarketBrief } from "./market-intel";
import SavedAnalysis from "./saved-analysis/SavedAnalysis";
import { useLiveMarkets } from "@/lib/use-live-fx";
import { FxPairExchangeRateChart, loadPairChartHistory, type PairChartInstrument, type PairChartRange } from "./fx-pair-exchange-rate-chart";
import { formatNumber } from "@/lib/fx";
import { apiRequest } from "@/services/api-client"; // TWAI_PRICE_ALERTS_API
import { getUserNotifications, markUserNotificationRead, markAllUserNotificationsRead, type UserNotification } from "@/services/notifications";
import type { SubscriptionAccess } from "@/services/subscription-access";
import { FREE_DEFAULT_MODULES, FREE_DAILY_AI_ANALYSES, subscriptionMenuSlug } from "@/data/subscription-module-catalog";

type Entry = { id: string; text: string; date: string };
type Alert = { id: string; symbol: string; price: number; currency?: string; name?: string; direction?: "above" | "below" };
const researchModules: Record<string,string> = {
  "Overview":"overview","Watchlist":"watchlist","Trading News AI":"news","Economic Calendar":"calendar",
  "Chart & Strategy AI":"chart","Calculators":"calculator","Account Auditor":"journal","Risk Planner":"risk",
  "Pre-Trade Checklist":"checklist","Why Market Moving?":"moving","Central Bank Intelligence":"central",
  "News Impact Analyzer":"impact","Daily Market Brief":"brief","Brokers & prop firms":"broker",
  "Price prediction":"prediction","General chat":"general"
};
type Message = { meta?:string; moduleKey?:string; role: "user" | "assistant"; text: string };
type GuestAiQuota = { limit: number; used: number; remaining: number; resetAt?: string; storage?: string };
const GUEST_AI_LIMIT = 2;
const GUEST_AI_QUOTA_KEY = "tb_guest_ai_usage_v1";
function guestUtcDay() { return new Date().toISOString().slice(0, 10); }
function readGuestAiQuota(): GuestAiQuota {
  if (typeof window === "undefined") return { limit: GUEST_AI_LIMIT, used: 0, remaining: GUEST_AI_LIMIT };
  try {
    const raw = window.localStorage.getItem(GUEST_AI_QUOTA_KEY);
    if (!raw) return { limit: GUEST_AI_LIMIT, used: 0, remaining: GUEST_AI_LIMIT };
    const parsed = JSON.parse(raw) as { day?: string; used?: number };
    const used = parsed.day === guestUtcDay() && Number.isFinite(parsed.used) ? Math.min(GUEST_AI_LIMIT, Math.max(0, Number(parsed.used))) : 0;
    return { limit: GUEST_AI_LIMIT, used, remaining: Math.max(0, GUEST_AI_LIMIT - used) };
  } catch { return { limit: GUEST_AI_LIMIT, used: 0, remaining: GUEST_AI_LIMIT }; }
}
function saveGuestAiQuota(quota: GuestAiQuota) {
  try { window.localStorage.setItem(GUEST_AI_QUOTA_KEY, JSON.stringify({ day: guestUtcDay(), used: Math.min(GUEST_AI_LIMIT, Math.max(0, quota.used)) })); } catch { /* Server quota remains authoritative. */ }
}
type ChatThread = { id: string; title: string; messages: Message[]; updatedAt: string };
type DisplayCurrency = "USD" | "INR" | "EUR" | "GBP" | "AED" | "JPY" | "CAD" | "AUD" | "CHF" | "CNY";
const displayCurrencies: DisplayCurrency[] = ["USD", "INR", "EUR", "GBP", "AED", "JPY", "CAD", "AUD", "CHF", "CNY"];
function MarketBoardWrapper({ expandedByDefault, children }: { expandedByDefault: boolean; children: ReactNode }) {
  return <details className="intelligence-market-board" open={expandedByDefault || undefined}>
    <summary><ChartNoAxesCombined size={18} /><span><strong>Sample market research board</strong><small>Open interactive charts, sample prices and watchlist controls</small></span><ChevronDown size={17}/></summary>
    <div className="intelligence-market-board-content">{children}</div>
  </details>;
}
const noteSchema = z
  .string()
  .trim()
  .min(3, "Write at least 3 characters.")
  .max(2000, "Keep your note under 2,000 characters.");
const alertSchema = z.coerce
  .number()
  .positive("Enter a price greater than zero.")
  .max(100000000, "Enter a price below 100 million.");
function getDisplayPlanLabel(value?: string | null) {
  const normalized = value?.trim();
  if (!normalized || /^(none|null|undefined|no plan)$/i.test(normalized)) return "Free plan";
  return /plan$/i.test(normalized) ? normalized : `${normalized} plan`;
}
function formatNotificationTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (elapsedSeconds < 60) return "Just now";
  if (elapsedSeconds < 3600) return `${Math.floor(elapsedSeconds / 60)}m ago`;
  if (elapsedSeconds < 86400) return `${Math.floor(elapsedSeconds / 3600)}h ago`;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(date);
}
export function Workspace({
  preview = false,
  onClose,
  initialTab = "Overview",
  moduleAccess = null,
  guestMode = false,
}: {
  preview?: boolean;
  onClose?: () => void;
  initialTab?: string;
  moduleAccess?: SubscriptionAccess | null;
  guestMode?: boolean;
}) {
  const activeTab = useDashboardNavigationStore((state) => state.activeTab);
  const setActiveTab = useDashboardNavigationStore((state) => state.setActiveTab);
  const [lockedModuleLabel, setLockedModuleLabel] = useState<string | null>(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const isModuleAccessible = (label: string) => {
    if (guestMode) return label === "AI assistant";
    if (!moduleAccess) return true; // compatibility with API servers not yet exposing entitlements
    if (["Subscriptions", "Help & resources", "Help"].includes(label)) return true;
    const slug = subscriptionMenuSlug(label);
    if (!moduleAccess.hasActiveSubscription || moduleAccess.isDefaultFree) {
      return moduleAccess.modules.includes(slug) || (FREE_DEFAULT_MODULES as readonly string[]).includes(slug);
    }
    return moduleAccess.modules.includes(slug);
  };
  // Plan selection is user-initiated only. Do not auto-open it on refresh,
  // module navigation, or when entering the AI Assistant. Explicit plan actions remain active.
  const initialTabApplied = useRef(false);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, setActiveTab]);
  useEffect(() => {
    if (!initialTabApplied.current) {
      initialTabApplied.current = true;
      return;
    }
    if (guestMode && activeTab !== "AI assistant") {
      setLockedModuleLabel(activeTab);
      setActiveTab("AI assistant");
      return;
    }
    if (!isModuleAccessible(activeTab)) {
      setLockedModuleLabel(activeTab);
      setActiveTab("Subscriptions");
    }
  // The API entitlement object is stable for the lifetime of this dashboard session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, moduleAccess, guestMode, setActiveTab]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [menuCategory, setMenuCategory] = useState<SidebarCategory>("workspace");
  const [floatingAiOpen, setFloatingAiOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [markingAllNotificationsRead, setMarkingAllNotificationsRead] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const refreshNotifications = useCallback(async (silent = false) => {
    if (!silent) setNotificationsLoading(true);
    try {
      const feed = await getUserNotifications();
      setNotifications(feed.notifications);
      setUnreadNotificationCount(feed.unreadCount);
      setNotificationsError("");
    } catch (error) {
      console.warn("Unable to load Trader Bridge notifications", error);
      setNotificationsError("Notifications could not be loaded. Check your connection and try again.");
    } finally {
      if (!silent) setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (preview || guestMode) return;
    void refreshNotifications(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshNotifications(true);
    }, 30_000);
    const refreshOnFocus = () => void refreshNotifications(true);
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [preview, guestMode, refreshNotifications]);

  async function handleMarkAllNotificationsRead() {
    if (markingAllNotificationsRead || unreadNotificationCount === 0) return;
    setMarkingAllNotificationsRead(true);
    try {
      await markAllUserNotificationsRead();
      const readAt = new Date().toISOString();
      setNotifications((items) => items.map((item) => ({ ...item, readAt: item.readAt ?? readAt })));
      setUnreadNotificationCount(0);
      setNotificationsError("");
    } catch (error) {
      console.warn("Unable to mark Trader Bridge notifications as read", error);
      setNotificationsError("Could not mark notifications as read. Please try again.");
    } finally {
      setMarkingAllNotificationsRead(false);
    }
  }

  async function handleNotificationOpen(item: UserNotification) {
    if (!item.readAt) {
      try {
        await markUserNotificationRead(item.id);
        const readAt = new Date().toISOString();
        setNotifications((items) => items.map((notification) => notification.id === item.id ? { ...notification, readAt } : notification));
        setUnreadNotificationCount((count) => Math.max(0, count - 1));
      } catch (error) {
        console.warn("Unable to mark Trader Bridge notification as read", error);
        setNotificationsError("This notification could not be marked as read.");
      }
    }
    setNotificationsOpen(false);
    if (item.href) {
      try {
        const destination = new URL(item.href, window.location.origin);
        if (destination.origin === window.location.origin && destination.pathname.startsWith("/dashboard/")) {
          window.location.assign(destination.toString());
        }
      } catch {
        // Ignore malformed or non-local notification links.
      }
    }
  }
  const [dashboardTopbarHidden, setDashboardTopbarHidden] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>("USD");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("twai-display-currency");
      if (saved && displayCurrencies.includes(saved as DisplayCurrency)) setDisplayCurrency(saved as DisplayCurrency);
    } catch { /* currency preference storage is optional */ }
  }, []);
  /* V19 assistant page scroll reset */
  useEffect(() => {
    if (activeTab !== "AI assistant") return;
    const page = document.querySelector<HTMLElement>(".workspace-main");
    if (page) page.scrollTop = 0;
  }, [activeTab]);

  // AI Assistant owns its own transcript scroll area; lock the outer document.
  useEffect(() => {
    if (preview || activeTab !== "AI assistant") return;
    const root = document.documentElement;
    const body = document.body;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    const previousBodyHeight = body.style.height;
    const previousBodyOverscroll = body.style.overscrollBehavior;

    root.classList.add("twai-assistant-page-lock");
    body.classList.add("twai-assistant-page-lock");
    root.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.height = "100dvh";
    body.style.overscrollBehavior = "none";

    return () => {
      root.classList.remove("twai-assistant-page-lock");
      body.classList.remove("twai-assistant-page-lock");
      root.style.overflow = previousRootOverflow;
      body.style.overflow = previousBodyOverflow;
      body.style.height = previousBodyHeight;
      body.style.overscrollBehavior = previousBodyOverscroll;
    };
  }, [preview, activeTab]);


  const sidebarNavRef = useRef<HTMLElement | null>(null);
  const [selected, setSelected] = useState(markets[0]);
  const [timeframe, setTimeframe] = useState("1D");
  const [category, setCategory] = useState("All markets");
  const [query, setQuery] = useState("");
  const { data, update, storageError } = useWorkspace();
  const { profile, setProfile, refreshProfile } = useUserProfile(!guestMode);
  const [userProfileOpen, setUserProfileOpen] = useState(false);
  useEffect(() => {
    if (guestMode || !profile) return;
    const complete = Boolean(
      profile.name?.trim() &&
      profile.phone?.trim() &&
      profile.whatsappNumber?.trim() &&
      profile.career?.trim() &&
      profile.country?.trim()
    );
    if (!complete) setUserProfileOpen(true);
  }, [profile]);
  const [passportEditOpen, setPassportEditOpen] = useState(false);
  const [passwordEditOpen, setPasswordEditOpen] = useState(false);
  const [passportName, setPassportName] = useState("Trader");
  const [passportEmail, setPassportEmail] = useState("trader@example.com");
  const [passportMessage, setPassportMessage] = useState("");
  const [passportError, setPassportError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  useEffect(() => {
    if (!mobileNavOpen) return;
    const navElement = sidebarNavRef.current;
    if (navElement) {
      navElement.scrollTop = 0;
    }
  }, [mobileNavOpen]);

  useEffect(() => {
    if (profile?.name) setPassportName(profile.name);
    if (profile?.email) setPassportEmail(profile.email);
  }, [profile?.name, profile?.email]);
  function savePassportProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = passportName.trim();
    const email = passportEmail.trim();
    if (name.length < 2 || name.length > 60) {
      setPassportError("Enter a name between 2 and 60 characters.");
      return;
    }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      setPassportError("Enter a valid email address.");
      return;
    }
    try {
      const existing = JSON.parse(localStorage.getItem("twai-profile") || "{}");
      localStorage.setItem("twai-profile", JSON.stringify({
        name, email, plan: typeof existing.plan === "string" ? existing.plan : "Free",
      }));
      setPassportError("");
      setPassportMessage("Your profile details were saved in this browser.");
      setPassportEditOpen(false);
      window.dispatchEvent(new Event("twai-storage"));
    } catch {
      setPassportError("Could not save profile details in browser storage.");
    }
  }
  function savePassportPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const current = String(form.get("currentPassword") || "");
    const next = String(form.get("newPassword") || "");
    const confirm = String(form.get("confirmPassword") || "");
    if (current.length < 1) {
      setPassportError("Enter your current password.");
      return;
    }
    if (next.length < 8) {
      setPassportError("New password must contain at least 8 characters.");
      return;
    }
    if (next !== confirm) {
      setPassportError("New password and confirmation do not match.");
      return;
    }
    setPassportError("");
    setPasswordMessage("Password form validated. Connect the authentication API to securely update your password.");
    setPasswordEditOpen(false);
    e.currentTarget.reset();
  }
  const { watchlist, entries } = data;
  const setWatchlist = (v: string[] | ((w: string[]) => string[])) =>
    update("watchlist", v);
  const setEntries = (v: Entry[] | ((w: Entry[]) => Entry[])) =>
    update("entries", v);
  // TWAI_JOURNAL_API_LOAD: hydrate this user's journal from the authenticated backend.
  useEffect(() => {
    if (guestMode) return;
    let active = true;
    void apiRequest<{ success: boolean; data: Entry[] }>("/user/journal")
      .then((response) => {
        if (active && response.success && Array.isArray(response.data)) update("entries", response.data);
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Unable to load your journal entries.");
      });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestMode]);

  // TWAI_PRICE_ALERTS_API: price targets are loaded from the authenticated backend account.
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertSearch, setAlertSearch] = useState("");
  const filteredAlerts = alerts.filter((alert) => `${alert.name ?? ""} ${alert.symbol} ${alert.direction ?? ""} ${alert.price} ${alert.currency ?? ""}`.toLowerCase().includes(alertSearch.trim().toLowerCase()));
  const [alertsLoaded, setAlertsLoaded] = useState(false);
  const [alertsError, setAlertsError] = useState("");
  useEffect(() => {
    if (guestMode) return;
    let active = true;
    apiRequest<{ success: boolean; data: Alert[] }>("/user/alerts")
      .then((result) => {
        if (active) setAlerts(Array.isArray(result.data) ? result.data : []);
      })
      .catch((requestError: unknown) => {
        if (active) setAlertsError(requestError instanceof Error ? requestError.message : "Unable to load your saved price alerts.");
      })
      .finally(() => {
        if (active) setAlertsLoaded(true);
      });
    return () => { active = false; };
  }, [guestMode]);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertSymbol, setAlertSymbol] = useState("");
  const live = useLiveMarkets(displayCurrency, activeTab === "Alerts" || activeTab === "Watchlist" || activeTab === "AI assistant" || alertOpen);
  // In-app notice when a live price reaches an alert target (checked while live prices are loaded).
  const notifiedAlerts = useRef<Set<string>>(new Set());
  const [alertBanner, setAlertBanner] = useState("");
  useEffect(() => {
    for (const a of alerts) {
      if (!a.direction || notifiedAlerts.current.has(a.id)) continue;
      const item = live.ticker.find((entry) => entry.symbol === a.symbol);
      if (!item) continue;
      const target = live.convert(a.price, a.currency ?? "USD");
      const now = live.convert(item.lastPrice, item.priceUnit);
      if (!target.ok || !now.ok || target.value == null || now.value == null) continue;
      if (a.direction === "above" ? now.value >= target.value : now.value <= target.value) {
        notifiedAlerts.current.add(a.id);
        setAlertBanner(`${a.name || a.symbol} reached your target of ${formatNumber(target.value)} ${target.unit} (now ${formatNumber(now.value)} ${now.unit}).`);
      }
    }
  }, [alerts, live.ticker, live.convert]);
  const [note, setNote] = useState("");
  const [journalSearch, setJournalSearch] = useState("");
  const filteredJournalEntries = entries.filter((entry) => `${entry.text} ${new Date(entry.date).toLocaleString()}`.toLowerCase().includes(journalSearch.trim().toLowerCase()));
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const pendingAssistantSubmissionRef = useRef<string | null>(null);
  const [chatError, setChatError] = useState("");
  const [chatQuotaReached, setChatQuotaReached] = useState(false);
  const [chatTokenTopupRequired, setChatTokenTopupRequired] = useState(false);
  const [chatCanBuyWalletCredits, setChatCanBuyWalletCredits] = useState(false);
  const [guestAiQuota, setGuestAiQuota] = useState<GuestAiQuota>({ limit: GUEST_AI_LIMIT, used: 0, remaining: GUEST_AI_LIMIT });
  const [aiUsage, setAiUsage] = useState<AiUsageSnapshot | null>(moduleAccess?.aiUsage ?? null);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState("current");
  const [attachmentError, setAttachmentError] = useState("");
  const [chatHydrated, setChatHydrated] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [thinking, setThinking] = useState(false);
  const [assistantMarketType, setAssistantMarketType] = useState("");
  const [assistantInstrument, setAssistantInstrument] = useState("");
  const [assistantPairSelection, setAssistantPairSelection] = useState<PairChartInstrument | null>(null);
  const [assistantChartPinned, setAssistantChartPinned] = useState(true);
  const [assistantChartRange, setAssistantChartRange] = useState<PairChartRange>("24h");
  const [assistantTopic, setAssistantTopic] = useState("");
  const [assistantTimeframe, setAssistantTimeframe] = useState("");
  const [assistantStyle, setAssistantStyle] = useState("");
  const [assistantExperience, setAssistantExperience] = useState("");
  const [assistantCapital, setAssistantCapital] = useState("");
  const [assistantRisk, setAssistantRisk] = useState("");
  const [passportPrefilled, setPassportPrefilled] = useState(false);
  const [typingIndex, setTypingIndex] = useState(-1);
  const passportTried = useRef(false);
  const [assistantFlowStep, setAssistantFlowStep] = useState(5);
  const [assistantAttachment, setAssistantAttachment] = useState<File | null>(null);
  useEffect(() => { if (guestMode) setGuestAiQuota(readGuestAiQuota()); }, [guestMode]);
  const assistantReady = assistantFlowStep === 5;
/* V20 FIX: assistant transcript auto-scroll after messages initialization */
  useEffect(() => {
    if (activeTab !== "AI assistant" || messages.length === 0) return;
    const transcript = document.querySelector<HTMLElement>(".assistant-chat-transcript");
    if (transcript) transcript.scrollTop = transcript.scrollHeight;
  }, [activeTab, messages.length, thinking, assistantFlowStep]);
  // Restore previous research, and transfer the public landing page's draft.
  useEffect(() => {
    if (guestMode) {
      setActiveChatId(`guest-${crypto.randomUUID()}`);
      setChatThreads([]);
      setMessages([]); setAssistantModule("");
      setPrompt("");
      setChatHydrated(true);
      return;
    }
    try {
      const storedThreads = JSON.parse(localStorage.getItem("twai-chat-threads") || "[]") as ChatThread[];
      if (Array.isArray(storedThreads) && storedThreads.length > 0) {
        const clean = storedThreads.filter((thread) => thread && typeof thread.id === "string" && Array.isArray(thread.messages))
          .slice(0, 12).map((thread) => ({ ...thread, messages: thread.messages.filter((m) =>
            m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string"
          ).slice(-36) }));
        if (clean.length) { setChatThreads(clean); setActiveChatId(clean[0].id); setMessages(clean[0].messages); setAssistantModule(clean[0].messages.at(-1)?.moduleKey||""); }
      } else {
        const legacy = JSON.parse(localStorage.getItem("twai-assistant-messages") || "[]") as Message[];
        if (Array.isArray(legacy)) setMessages(legacy.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string").slice(-36));
      }
      const pending = sessionStorage.getItem("twai-pending-prompt");
      if (pending) {
        setPrompt(pending.slice(0, 2000));
        sessionStorage.removeItem("twai-pending-prompt");
      }
      void consumePendingChart().then((file) => {
        if (file) setAssistantAttachment(file);
      }).catch(() => { /* IndexedDB may not be available in private mode. */ });
    } catch { /* storage is optional */ }
    setChatHydrated(true);
  }, [guestMode]);
  useEffect(() => {
    if (guestMode || !chatHydrated) return;
    setChatThreads((current) => {
      const entry: ChatThread = {
        id: activeChatId,
        title: messages.find((m) => m.role === "user")?.text.slice(0, 38) || "New conversation",
        messages: messages.slice(-36),
        updatedAt: new Date().toISOString(),
      };
      const next = [entry, ...current.filter((t) => t.id !== activeChatId)].slice(0, 12);
      try { localStorage.setItem("twai-chat-threads", JSON.stringify(next)); }
      catch { /* storage may be disabled */ }
      return next;
    });
  }, [guestMode, chatHydrated, messages, activeChatId]);
  /* Prefill the research context from the Trader Passport (only fields the user has not set yet). */
  function applyPassportContext(force = false) {
    void getMyPassport().then(({ passport }) => {
      if (!passport) return;
      const marketsList = (passport.markets ?? []).map((m) => String(m).toLowerCase());
      const marketKey = Object.keys(assistantInstrumentChoices).find((k) => marketsList.some((m) => m.includes(k.toLowerCase().slice(0, 5))));
      const text = (v: unknown) => String(v ?? "");
      const experience = /begin/i.test(text(passport.experience)) ? "Beginner" : /inter/i.test(text(passport.experience)) ? "Intermediate" : /adv|expert|pro/i.test(text(passport.experience)) ? "Advanced" : "";
      const style = /scalp/i.test(text(passport.style)) ? "Scalping" : /intra|day/i.test(text(passport.style)) ? "Intraday" : /swing/i.test(text(passport.style)) ? "Swing" : /position|long/i.test(text(passport.style)) ? "Position" : "";
      const risk = /conserv|low/i.test(text(passport.riskProfile)) ? "Conservative" : /balanc|moder|medium/i.test(text(passport.riskProfile)) ? "Balanced" : /aggress|high/i.test(text(passport.riskProfile)) ? "Aggressive" : "";
      let applied = false;
      if (marketKey && (force || !assistantMarketType)) { setAssistantMarketType(marketKey); if (force || !assistantInstrument) setAssistantInstrument(assistantInstrumentChoices[marketKey][0]); applied = true; }
      if (experience && (force || !assistantExperience)) { setAssistantExperience(experience); applied = true; }
      if (style && (force || !assistantStyle)) { const st = assistantStyleChoices.find((x) => x.label === style); if (st) { setAssistantStyle(st.label); setAssistantTimeframe(st.timeframe); applied = true; } }
      if (risk && (force || !assistantRisk)) { setAssistantRisk(risk); applied = true; }
      if (applied) setPassportPrefilled(true);
    }).catch(() => undefined);
  }
  function changeAssistantContext(key: ContextKey, value: string) {
    if (key === "market") { setAssistantPairSelection(null); setAssistantMarketType(value); setAssistantInstrument(value ? assistantInstrumentChoices[value]?.[0] ?? "" : ""); }
    else if (key === "instrument") { setAssistantPairSelection(null); setAssistantInstrument(value); }
    else if (key === "topic") setAssistantTopic(value);
    else if (key === "style") { const st = assistantStyleChoices.find((x) => x.label === value); setAssistantStyle(value); setAssistantTimeframe(st?.timeframe ?? ""); }
    else if (key === "experience") setAssistantExperience(value);
    else if (key === "capital") setAssistantCapital(value);
    else if (key === "risk") setAssistantRisk(value);
  }
  function clearAssistantContext() {
    setAssistantPairSelection(null); setAssistantMarketType(""); setAssistantInstrument(""); setAssistantTopic(""); setAssistantStyle(""); setAssistantTimeframe("");
    setAssistantExperience(""); setAssistantCapital(""); setAssistantRisk(""); setPassportPrefilled(false);
  }
  function scrollTranscriptIfNearBottom() {
    const el = document.querySelector<HTMLElement>(".assistant-chat-transcript");
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 140) el.scrollTop = el.scrollHeight;
  }
  useEffect(() => {
    if (guestMode || activeTab !== "AI assistant" || passportTried.current) return;
    passportTried.current = true;
    applyPassportContext(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, guestMode]);
  useEffect(() => { setTypingIndex(-1); setAiMeta(""); }, [activeChatId]);

  function openConversation(id: string) {
    if (thinking || id === activeChatId) return;
    const thread = chatThreads.find((t) => t.id === id);
    if (!thread) return;
    setActiveChatId(id); setMessages(thread.messages); setAssistantModule(thread.messages.at(-1)?.moduleKey||""); setPrompt(""); setChatError(""); setAssistantAttachment(null); setAssistantPairSelection(null);
  }
  const [assistantModule,setAssistantModule]=useState("");
  const [aiMeta, setAiMeta] = useState("");
  useEffect(() => {
    if (moduleAccess?.aiUsage) setAiUsage(moduleAccess.aiUsage);
  }, [moduleAccess?.aiUsage]);
  const isFreeAccount = Boolean(moduleAccess && (!moduleAccess.hasActiveSubscription || moduleAccess.isDefaultFree));
  const aiDailyLimit = moduleAccess?.aiAnalysesPerDay ?? (isFreeAccount ? FREE_DAILY_AI_ANALYSES : null);
  async function ask(text: string) {
    const parsed = z.string().trim().min(3).max(3900).safeParse(text);
    if (!parsed.success || thinking) return;
    const nextMessages: Message[] = [...messages, { role: "user", text: parsed.data }];
    const predictionMode = assistantModule==="prediction" || (!assistantModule && (/prediction/i.test(assistantTopic) || /\b(predict|prediction|forecast|price target|where (?:will|could) .* (?:go|trade))\b/i.test(parsed.data)));
    const predictionInstructions = predictionMode ? [
      "AI PRICE PREDICTION MODE Ã¢â‚¬â€ provide a conditional, evidence-based forecast, not a guarantee or trading signal.",
      `Forecast horizon: use the selected trading style timeframe${assistantTimeframe ? ` (${assistantTimeframe})` : " if set"}; otherwise clearly state and justify a short-term horizon rather than silently assuming one.`,
      "Structure the answer as: (1) current observed price and data timestamp, (2) directional bias: bullish, bearish or neutral, (3) base/upside/downside scenarios, (4) expected range or levels only when they can be derived from supplied data with assumptions stated, (5) confidence: low/moderate/high with reasons, (6) catalysts and confirmation triggers, (7) invalidation conditions and key risks.",
      "Use the selected pair's supplied chart observations and live quote when available. Clearly separate observed facts from forecast assumptions. Do not invent prices, probabilities, OHLC candles, trading volume, RSI, moving averages, news or indicator readings. If data is missing or insufficient, say so and give a qualitative scenario or ask for the required instrument/data. Never present a forecast as certain or as personalized financial advice.",
    ].join("\n") : "";
    const moduleKey = assistantModule || (predictionMode?"prediction":undefined);
    const chartRequest=moduleKey ? ["watchlist","chart","prediction"].includes(moduleKey) :
      Boolean(assistantAttachment || /\b(chart|pair|support|resistance|price|trend|strategy|rsi|candles?|breakout|technical|timeframe)\b/i.test(parsed.data));
    const contextParts = (moduleKey && !chartRequest && moduleKey!=="general" ? [] : [
      assistantMarketType && `Market: ${assistantMarketType}`,
      assistantInstrument && `Instrument: ${assistantInstrument}`,
      assistantTopic && `Focus: ${assistantTopic}`,
      assistantStyle && `Trading style: ${assistantStyle}`,
      assistantTimeframe && `Timeframe: ${assistantTimeframe}`,
      assistantExperience && `Experience: ${assistantExperience}`,
      assistantCapital && `Capital: ${assistantCapital}`,
      assistantRisk && `Risk profile: ${assistantRisk}`,
      predictionInstructions,
    ]).filter(Boolean);
    setChatError(""); setChatQuotaReached(false); setChatTokenTopupRequired(false); setChatCanBuyWalletCredits(false); setAttachmentError(""); setThinking(true);
    setMessages(nextMessages); setPrompt("");
    let guestQuotaRejected = false;
    try {
      if (guestMode) {
        if (guestAiQuota.remaining <= 0) {
          guestQuotaRejected = true;
          throw new Error("Your two free AI questions for today have been used. Sign in or create an account to continue.");
        }
        const image = assistantAttachment ? await imageAsDataUrl(assistantAttachment) : null;
        const response = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            messages: nextMessages.slice(-3).map(({ role, text }) => ({ role, text })),
            image,
            context: contextParts.join(" | ").slice(0, 600),
          }),
        });
        const payload = await response.json() as { answer?: string; error?: string; guestQuota?: GuestAiQuota };
        if (payload.guestQuota) { setGuestAiQuota(payload.guestQuota); saveGuestAiQuota(payload.guestQuota); }
        if (!response.ok) {
          guestQuotaRejected = response.status === 429;
          throw new Error(payload.error || "Guest AI request failed. Please try again.");
        }
        setMessages((current) => { setTypingIndex(current.length); return [...current, { role: "assistant", text: payload.answer || "The AI returned an empty response." }]; });
        setAiMeta(`Guest AI · ${payload.guestQuota?.remaining ?? Math.max(0, guestAiQuota.remaining - 1)} of ${GUEST_AI_LIMIT} questions left today`);
        setAssistantAttachment(null);
        return;
      }
      // Fetch the exact selected pair/timeframe history before sending the prompt.
      // This also covers auto-submitted Ask AI requests arriving from other modules.
      const pairChartContext = chartRequest ? await buildAssistantPairChartContext(assistantPairForChart, assistantChartRange) : "";
      if (pairChartContext) contextParts.push(pairChartContext);
      const image = assistantAttachment ? await imageAsDataUrl(assistantAttachment) : null;
      const result = await askTraderWorld(nextMessages, image, contextParts.join(" | "),undefined,undefined,moduleKey);
      setMessages((current) => { setTypingIndex(current.length); return [...current, { role: "assistant", text: result.answer, meta:result.meta, moduleKey:assistantModule }]; });
      setAiMeta(result.meta);
      if (result.usage) setAiUsage(result.usage);
      setAssistantAttachment(null);
    } catch (error) {
      setChatQuotaReached(guestQuotaRejected || error instanceof AssistantQuotaError);
      setChatTokenTopupRequired(error instanceof AssistantTokenLimitError);
      setChatCanBuyWalletCredits(error instanceof AssistantTokenLimitError && error.canBuyWalletCredits);
      setChatError(error instanceof Error ? error.message : "AI request failed.");
      // Keep text available to retry without duplicating the user turn.
      setMessages(messages);
      setPrompt(parsed.data);
    } finally {
      setThinking(false);
    }
  }
  /** Start a fresh AI research request from another module and submit it after the AI tab mounts. */
  function startAssistantResearch(value: string, pair?: PairChartInstrument) {
    const requestText = value.trim();
    if (thinking || requestText.length < 3) return;

    pendingAssistantSubmissionRef.current = requestText;
    setActiveChatId(crypto.randomUUID());
    setMessages([]); setAssistantModule(researchModules[activeTab]||"");
    setTypingIndex(-1);
    setChatError("");
    setChatQuotaReached(false);
    setChatTokenTopupRequired(false);
    setChatCanBuyWalletCredits(false);
    setAttachmentError("");
    setAssistantAttachment(null);
    setPrompt(requestText);

    if (pair) {
      setAssistantChartRange("24h");
      setAssistantPairSelection(pair);
      setAssistantMarketType(pair.market === "FOREX" ? "Forex" : "Crypto");
      setAssistantInstrument(pair.baseCurrency && pair.quoteCurrency ? `${pair.baseCurrency}/${pair.quoteCurrency}` : pair.symbol);
    } else {
      setAssistantPairSelection(null);
    }

    setActiveTab("AI assistant");
  }

  const askAssistantRef = useRef(ask);
  askAssistantRef.current = ask;

  // Research-module Ask AI actions previously only filled the composer. Submit once
  // the AI Assistant tab is active and the new-conversation state has committed.
  useEffect(() => {
    if (activeTab !== "AI assistant" || thinking) return;
    const queuedPrompt = pendingAssistantSubmissionRef.current;
    if (!queuedPrompt) return;
    pendingAssistantSubmissionRef.current = null;
    void askAssistantRef.current(queuedPrompt);
  }, [activeTab, messages, thinking]);

  function newConversation() {
    if (thinking) return;
    setActiveChatId(crypto.randomUUID()); setMessages([]); setAssistantModule(""); setPrompt(""); setChatError(""); setAssistantAttachment(null); setAssistantPairSelection(null);
  }
  function toggleWatch(symbol: string) {
    setWatchlist((w) =>
      w.includes(symbol) ? w.filter((s) => s !== symbol) : [...w, symbol],
    );
  }
  // TWAI_JOURNAL_API_SAVE: persist entries through the authenticated backend.
  async function saveNote(e: FormEvent) {
    e.preventDefault();
    const result = noteSchema.safeParse(note);
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setError("");
    try {
      const response = await apiRequest<{ success: boolean; data: Entry }>("/user/journal", {
        method: "POST",
        body: JSON.stringify({ text: result.data }),
      });
      if (!response.success || !response.data?.id) throw new Error("Journal entry was not saved.");
      setEntries((current) => [response.data, ...current.filter((entry) => entry.id !== response.data.id)]);
      setNote("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save your journal entry.");
    }
  }

  async function removeJournalEntry(entryId: string) {
    setError("");
    try {
      await apiRequest<{ success: boolean }>(`/user/journal/${encodeURIComponent(entryId)}`, { method: "DELETE" });
      setEntries((current) => current.filter((entry) => entry.id !== entryId));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to delete your journal entry.");
    }
  }
  async function saveAlert(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const result = alertSchema.safeParse(form.get("price"));
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    const symbol = String(form.get("symbol") || "") || alertSymbol || selected.symbol;
    const item = live.ticker.find((entry) => entry.symbol === symbol);
    if (!item) {
      setError("Choose an available live market instrument before saving this alert.");
      return;
    }
    const current = live.convert(item.lastPrice, item.priceUnit);
    const direction: "above" | "below" | undefined = current?.ok && current.value != null ? (result.data >= current.value ? "above" : "below") : undefined;

    try {
      const response = await apiRequest<{ success: boolean; data: Alert }>("/user/alerts", {
        method: "POST",
        body: JSON.stringify({
          instrumentId: item.id,
          targetPrice: result.data,
          targetCurrency: displayCurrency,
          direction: direction ? direction.toUpperCase() : null
        })
      });
      setAlerts((previous) => [response.data, ...previous]);
      setAlertsError("");
      setAlertOpen(false);
      setAlertSymbol("");
      setError("");
      setActiveTab("Alerts");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save this price alert to your account.");
    }
  }
  const visible = markets.filter(
    (m) =>
      (category === "All markets" || m.category === category) &&
      (activeTab !== "Watchlist" || watchlist.includes(m.symbol)) &&
      `${m.name} ${m.symbol}`.toLowerCase().includes(query.toLowerCase()),
  );
  const nav = workspaceNav;
  useEffect(() => { setMenuCategory(categoryForTab(activeTab)); }, [activeTab]);

  /* Remember the last page opened inside each category (Workspace / Analysis / Markets / Account). */
  const LAST_TAB_KEY = "twai-last-tab-by-category-v1";
  const [lastTabs, setLastTabs] = useState<Record<string, string>>({});
  useEffect(() => { try { const raw = window.localStorage.getItem(LAST_TAB_KEY); if (raw) setLastTabs(JSON.parse(raw)); } catch { /* storage blocked */ } }, []);
  useEffect(() => {
    const category = categoryForTab(activeTab);
    setLastTabs((prev) => {
      if (prev[category] === activeTab) return prev;
      const next = { ...prev, [category]: activeTab };
      try { window.localStorage.setItem(LAST_TAB_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
      return next;
    });
  }, [activeTab]);
  /** Clicking a category opens the page you used last in it (or its first page, e.g. AI assistant for Workspace). */
  function openCategory(category: SidebarCategory) {
    setMenuCategory(category);
    setMobileNavOpen(false);
    if (categoryForTab(activeTab) === category) return; // already inside this category: stay on the current page
    const groups = sidebarCategories.find((c) => c.id === category)?.groups ?? [];
    const labels = workspaceNav.filter((item) => groups.includes(item.group)).map((item) => (item.label === "Help & resources" ? "Help" : item.label));
    const remembered = lastTabs[category];
    const target = remembered && labels.includes(remembered) ? remembered : labels[0];
    if (target) { setActiveTab(target); setError(""); }
  }
  const builtTabs = ["Overview", "Tool library", "Trader Passport", "Watchlist", "AI assistant", "Alerts", "Journal", "Saved analysis", "Subscriptions", "Polls & Voting", "Help", "Trading News AI", "Economic Calendar", "Why Market Moving?", "Central Bank Intelligence", "News Impact Analyzer", "Daily Market Brief", "Chart & Strategy AI", "Calculators", "Account Auditor", "Risk Planner", "Pre-Trade Checklist", "AI Signal Analysis", "Broker comparison", "Prop firm comparison"];

  const marketTable = (
    <div className="market-table">
      <div className="table-header">
        <span>Asset</span>
        <span>Price</span>
        <span>24h change</span>
        <span className="table-trend">Last 24 hours</span>
        <span />
      </div>
      {visible.length ? (
        visible.map((m) => (
          <div
            key={m.symbol}
            className={`market-row ${selected.symbol === m.symbol ? "selected" : ""}`}
          >
            <button
              className="asset-button"
              onClick={() => setSelected(m)}
              aria-label={`View ${m.name}`}
            >
              <Coin symbol={m.symbol} color={m.color} />
              <span>
                <strong>{m.name}</strong>
                <small>{m.symbol}</small>
              </span>
            </button>
            <span className="table-price">{formatPrice(m.price)}</span>
            <span className={m.change >= 0 ? "positive" : "negative"}>
              {m.change > 0 ? "+" : ""}
              {m.change.toFixed(2)}%
            </span>
            <span className="table-trend">
              <PriceChart market={m} mini />
            </span>
            <button
              className={`icon-button star-button ${watchlist.includes(m.symbol) ? "starred" : ""}`}
              aria-label={`${watchlist.includes(m.symbol) ? "Remove" : "Add"} ${m.symbol} ${watchlist.includes(m.symbol) ? "from" : "to"} watchlist`}
              onClick={() => toggleWatch(m.symbol)}
            >
              <Star
                size={15}
                fill={watchlist.includes(m.symbol) ? "currentColor" : "none"}
              />
            </button>
          </div>
        ))
      ) : (
        <p className="empty-state">
          {activeTab === "Watchlist"
            ? "Your watchlist is empty. Add a star beside a market in Overview."
            : "No markets match your search."}
        </p>
      )}
    </div>
  );
  const assistantInstrumentChoices: Record<string, string[]> = {
    Forex: ["EUR/USD", "GBP/USD", "USD/INR", "USD/JPY", "AUD/USD", "USD/CAD", "USD/CHF", "NZD/USD", "EUR/GBP", "GBP/JPY"],
    Crypto: ["BTC/USDT", "ETH/USDT", "BNB/USDT", "SOL/USDT", "XRP/USDT", "ADA/USDT", "DOGE/USDT"],
    Stocks: ["AAPL", "MSFT", "NVDA", "TSLA", "AMZN", "GOOGL", "META"],
    Commodities: ["XAU/USD (Gold)", "XAG/USD (Silver)", "WTI Crude Oil", "Brent Crude", "Natural Gas"],
    Indices: ["US30", "NAS100", "SPX500", "GER40", "UK100", "NIFTY 50"],
  };

  const assistantPairForChart = useMemo<PairChartInstrument | null>(() => {
    if (assistantPairSelection) {
      const current = live.ticker.find((item) => item.id === assistantPairSelection.id);
      return current ? {
        ...assistantPairSelection,
        lastPrice: current.lastPrice,
        priceUpdatedAt: current.priceUpdatedAt,
      } : assistantPairSelection;
    }
    const recentUserMessages = messages.filter((message) => message.role === "user").slice(-6).reverse().map((message) => message.text);
    const mentionSources = [prompt, ...recentUserMessages, assistantInstrument].filter((value) => value.trim().length > 0);
    for (const sourceText of mentionSources) {
      const compactText = sourceText.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const pair = live.ticker.find((item) => {
        if (item.kind !== "PAIR") return false;
        const rawSymbol = item.symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
        const baseQuote = `${item.baseCurrency ?? ""}${item.quoteCurrency ?? ""}`.toUpperCase().replace(/[^A-Z0-9]/g, "");
        return (rawSymbol.length >= 6 && compactText.includes(rawSymbol)) || (baseQuote.length >= 6 && compactText.includes(baseQuote));
      });
      if (pair) return {
        id: pair.id,
        symbol: pair.symbol,
        market: pair.market,
        kind: "PAIR",
        baseCurrency: pair.baseCurrency,
        quoteCurrency: pair.quoteCurrency,
        lastPrice: pair.lastPrice,
        priceUpdatedAt: pair.priceUpdatedAt,
      };
    }
    return null;
  }, [assistantPairSelection, assistantInstrument, prompt, messages, live.ticker]);

  /** Fetch the same quote-currency history displayed by the pinned pair chart and pass
   * a compact, timestamped series to the AI. The API returns real close-price points;
   * this deliberately does not invent OHLC candles, volume or technical indicators. */
  async function buildAssistantPairChartContext(pair: PairChartInstrument | null, range: PairChartRange): Promise<string> {
    if (!pair) return "";
    const symbolParts = pair.symbol.toUpperCase().replace(/\s+/g, "").split("/");
    const base = (pair.baseCurrency || symbolParts[0] || "").toUpperCase();
    const quote = (pair.quoteCurrency || symbolParts[1] || "USD").toUpperCase();
    const pairLabel = `${base}/${quote}`;
    try {
      const response = await loadPairChartHistory(pair.id, pair.market, range, quote);
      const points = (response.data?.points ?? [])
        .map((point) => ({ time: point.time, value: Number(point.close) }))
        .filter((point) => Number.isFinite(point.value) && point.value > 0 && Number.isFinite(new Date(point.time).getTime()))
        .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
      if (pair.lastPrice != null && pair.lastPrice > 0 && pair.priceUpdatedAt) {
        const liveTime = new Date(pair.priceUpdatedAt).getTime();
        const lastTime = points.length ? new Date(points[points.length - 1].time).getTime() : 0;
        if (Number.isFinite(liveTime) && liveTime > lastTime) points.push({ time: pair.priceUpdatedAt, value: pair.lastPrice });
      }
      if (points.length < 2) {
        return [
          "SELECTED PAIR CHART CONTEXT:",
          `Pair: ${pairLabel}; selected chart range: ${range}; quote currency: ${quote}.`,
          `Historical chart data is unavailable (${response.data?.providerError || "fewer than two valid time-series points were returned"}).`,
          "Do not claim to have analyzed historical chart movement. Explain the data limitation and ask for a chart screenshot or a supported time range if needed.",
        ].join("\n");
      }
      const values = points.map((point) => point.value);
      const first = points[0];
      const last = points[points.length - 1];
      const change = first.value > 0 ? ((last.value - first.value) / first.value) * 100 : 0;
      const high = Math.max(...values);
      const low = Math.min(...values);
      const sampleLimit = 36;
      const sampled = Array.from({ length: Math.min(sampleLimit, points.length) }, (_, index) => {
        const sourceIndex = points.length <= sampleLimit ? index : Math.round(index * (points.length - 1) / (sampleLimit - 1));
        return points[sourceIndex];
      });
      const rate = (value: number) => Number(value.toPrecision(9)).toString();
      const source = response.data?.source || "Historical market-data provider";
      return [
        "ACTUAL SELECTED PAIR CHART DATA â€” use this supplied series when the user asks to analyze the visible chart:",
        `Pair: ${pairLabel} (${base} quoted in ${quote}); chart range: ${range}; y-axis unit: ${quote} per ${base}.`,
        `Data source: ${source}; valid close-price points returned: ${points.length}; sampled observations supplied: ${sampled.length}.`,

        ...(response.data?.stale ? ["Fresh provider data was temporarily rate-limited; this analysis uses the last successfully retrieved series and must identify it as potentially stale."] : []),
        `Window start: ${new Date(first.time).toISOString()} at ${rate(first.value)} ${quote}.`,
        `Window end: ${new Date(last.time).toISOString()} at ${rate(last.value)} ${quote}.`,
        `Window change: ${change >= 0 ? "+" : ""}${change.toFixed(3)}%; observed high: ${rate(high)} ${quote}; observed low: ${rate(low)} ${quote}.`,
        `Latest live price from selected instrument: ${pair.lastPrice == null ? "not supplied" : `${rate(pair.lastPrice)} ${quote}`} ${pair.priceUpdatedAt ? `at ${pair.priceUpdatedAt}` : ""}.`,
        "Sampled timestamped close-price observations (ISO timestamp = price in quote currency):",
        ...sampled.map((point) => `${new Date(point.time).toISOString()} = ${rate(point.value)} ${quote}`),
        "Analysis constraints: these are actual time-series close/spot observations, not OHLC candles or volume. Do not invent candle patterns, volume, RSI, moving averages or other indicators. Base conclusions on this series, cite its selected range, distinguish observation from inference, and state when the data is insufficient.",
      ].join("\n").slice(0, 4200);
    } catch (chartError) {
      const reason = chartError instanceof Error ? chartError.message : "Historical chart request failed";
      return [
        "SELECTED PAIR CHART CONTEXT:",
        `Pair: ${pairLabel}; selected chart range: ${range}; quote currency: ${quote}.`,
        `The historical chart data request failed: ${reason}.`,
        "Do not claim to have inspected the chart series; explain that the data is unavailable and ask the user to retry or attach a chart screenshot.",
      ].join("\n");
    }
  }

  const assistantGoalChoices = [
    "Chart & technical analysis",
    "AI price prediction & scenarios",
    "Price action & market structure",
    "News & fundamentals",
    "Risk & position sizing",
    "Trading basics & education",
  ];

  const assistantStyleChoices = [
    { label: "Scalping", detail: "1mâ€“5m", timeframe: "5m" },
    { label: "Intraday", detail: "15mâ€“1H", timeframe: "1H" },
    { label: "Swing", detail: "4Hâ€“1D", timeframe: "1D" },
    { label: "Position", detail: "1Wâ€“1M", timeframe: "1W" },
  ];

  function chooseAssistantMarket(value: string) {
    setAssistantPairSelection(null);
    setAssistantMarketType(value);
    setAssistantInstrument(assistantInstrumentChoices[value]?.[0] ?? "");
    setAssistantFlowStep(1);
  }

  function chooseAssistantFlowOption(value: string) {
    if (assistantFlowStep === 1) {
      setAssistantPairSelection(null);
      setAssistantInstrument(value);
      setAssistantFlowStep(2);
      return;
    }
    if (assistantFlowStep === 2) {
      setAssistantTopic(value);
      setAssistantFlowStep(3);
      return;
    }
    if (assistantFlowStep === 3) {
      const style = assistantStyleChoices.find((item) => item.label === value);
      if (style) {
        setAssistantStyle(style.label);
        setAssistantTimeframe(style.timeframe);
      }
      setAssistantFlowStep(4);
      return;
    }
    if (assistantFlowStep === 4) {
      setAssistantExperience(value);
      setAssistantFlowStep(5);
    }
  }

  const assistantFlowQuestion = [
    "Which market would you like to explore?",
    assistantMarketType === "Forex"
      ? "Which currency pair are you interested in?"
      : assistantMarketType === "Crypto"
        ? "Which coin or crypto pair should we look at?"
        : assistantMarketType === "Stocks"
          ? "Which company or stock do you want to explore?"
          : assistantMarketType === "Commodities"
            ? "Which commodity would you like to analyse?"
            : "Which market index should we focus on?",
    "What would you like help with?",
    "What is your trading style?",
    "How would you describe your trading experience?",
    "Your market workspace is ready. What would you like to explore first?",
  ][assistantFlowStep];

  const assistantGuidedFlow = (
    <div className="assistant-guided-flow">
      <div className="assistant-guided-intro">
        <span className="assistant-guided-kicker">TRADER WORLD AI</span>
        <p>Hi! Iâ€™ll help you set up your market view. Letâ€™s start with one quick question.</p>
      </div>

      {assistantFlowStep > 0 && (
        <div className="assistant-guided-history" aria-label="Your selected setup">
          <div><small>Market</small><strong>{assistantMarketType}</strong></div>
          {assistantFlowStep > 1 && <div><small>Instrument</small><strong>{assistantInstrument}</strong></div>}
          {assistantFlowStep > 2 && <div><small>Focus</small><strong>{assistantTopic}</strong></div>}
          {assistantFlowStep > 3 && <div><small>Style</small><strong>{assistantStyle} Â· {assistantTimeframe}</strong></div>}
          {assistantFlowStep > 4 && <div><small>Experience</small><strong>{assistantExperience}</strong></div>}
        </div>
      )}

      <div className="assistant-guided-bot-message">
        <span className="assistant-guided-bot-name">Trader World AI</span>
        <p>{assistantFlowQuestion}</p>
        {assistantFlowStep === 1 && <small>Choose a pair below. For example, Forex includes EUR/USD and GBP/JPY.</small>}
        {assistantFlowStep === 3 && <small>Iâ€™ll use the matching chart timeframe with your selected trading style.</small>}
      </div>

      {assistantFlowStep === 0 && (
        <div className="assistant-guided-choice-grid market-types">
          {["Forex", "Crypto", "Stocks", "Commodities", "Indices"].map((option) => (
            <button type="button" key={option} onClick={() => chooseAssistantMarket(option)}>{option}<span>â€º</span></button>
          ))}
        </div>
      )}

      {assistantFlowStep === 1 && (
        <div className="assistant-guided-choice-grid instruments">
          {(assistantInstrumentChoices[assistantMarketType] ?? []).map((option) => (
            <button type="button" key={option} onClick={() => chooseAssistantFlowOption(option)}>{option}<span>â€º</span></button>
          ))}
          <button type="button" onClick={() => chooseAssistantFlowOption("Other / Iâ€™ll specify in chat")}>Other / Iâ€™ll specify<span>â€º</span></button>
        </div>
      )}

      {assistantFlowStep === 2 && (
        <div className="assistant-guided-choice-grid goals">
          {assistantGoalChoices.map((option) => (
            <button type="button" key={option} onClick={() => chooseAssistantFlowOption(option)}>{option}<span>â€º</span></button>
          ))}
        </div>
      )}

      {assistantFlowStep === 3 && (
        <div className="assistant-guided-choice-grid styles">
          {assistantStyleChoices.map((option) => (
            <button type="button" key={option.label} onClick={() => chooseAssistantFlowOption(option.label)}>
              <strong>{option.label}</strong><small>{option.detail}</small><span>â€º</span>
            </button>
          ))}
        </div>
      )}

      {assistantFlowStep === 4 && (
        <div className="assistant-guided-choice-grid experience">
          {["Beginner", "Intermediate", "Advanced"].map((option) => (
            <button type="button" key={option} onClick={() => chooseAssistantFlowOption(option)}>{option}<span>â€º</span></button>
          ))}
        </div>
      )}

      {assistantReady && (
        <div className="assistant-guided-ready">
          <div className="assistant-guided-ready-title">Youâ€™re all set</div>
          <p>{assistantMarketType} Â· {assistantInstrument} Â· {assistantTopic} Â· {assistantStyle} ({assistantTimeframe}) Â· {assistantExperience}</p>
          <button type="button" onClick={() => setAssistantFlowStep(0)}>Change my setup</button>
        </div>
      )}
    </div>
  );

  const assistant = (
    <div className={`assistant-chat-shell ai-refined-chat ${messages.length > 0 ? "has-conversation" : "is-empty-conversation"}`}>
      {assistantPairForChart && assistantChartPinned && <div className="assistant-pair-chart-block assistant-pair-chart-block-pinned">
        <div className="assistant-pair-chart-pinbar">
          <span className="assistant-pair-chart-pin-status"><Pin size={13} /> Chart pinned</span>
          <button type="button" className="assistant-pair-chart-pin-toggle" onClick={() => setAssistantChartPinned(false)} aria-pressed="true" title="Unpin chart so it scrolls with the conversation">
            <PinOff size={14} /> Unpin chart
          </button>
        </div>
        <FxPairExchangeRateChart instrument={assistantPairForChart} range={assistantChartRange} onRangeChange={setAssistantChartRange} showRangeControls />
      </div>}
      <div className="assistant-chat-transcript" aria-live="polite" aria-label="Conversation">
        {assistantPairForChart && !assistantChartPinned && <div className="assistant-pair-chart-block assistant-pair-chart-block-unpinned">
          <div className="assistant-pair-chart-pinbar">
            <span className="assistant-pair-chart-pin-status"><PinOff size={13} /> Normal chat flow</span>
            <button type="button" className="assistant-pair-chart-pin-toggle" onClick={() => setAssistantChartPinned(true)} aria-pressed="false" title="Pin chart above the conversation while messages scroll">
              <Pin size={14} /> Pin chart
            </button>
          </div>
          <FxPairExchangeRateChart instrument={assistantPairForChart} range={assistantChartRange} onRangeChange={setAssistantChartRange} showRangeControls />
        </div>}
        {messages.length === 0 ? (
          <div className="assistant-welcome ai-chat-welcome">
            {!assistantReady ? assistantGuidedFlow : <>
              <span className="ai-welcome-eyebrow"><span className="ai-welcome-status" /> YOUR AI TRADING RESEARCH DESK <span className="ai-welcome-eyebrow-divider">/</span> TRADER WORLD AI</span>
              <span className="ai-chat-welcome-icon"><Sparkles size={28} strokeWidth={1.5}/></span>
              <h2>Clarity for every <em>market decision.</em></h2>
              <p>{guestMode ? "Ask Trader Bridge AI about markets, trading concepts and finance. Your guest chat starts fresh on each visit." : "Ask questions, explore charts, compare trading providers and plan your risk â€” all in one intelligent workspace."}</p>
              <div className="assistant-starters" aria-label="Suggested ways to begin">
                {[
                  { label: "Analyze a chart", prompt: "Help me analyze the market structure of my chart", icon: ChartNoAxesCombined },
                  { label: "Compare brokers", prompt: "How should I compare forex broker accounts and trading conditions?", icon: Building2 },
                  { label: "Plan my risk", prompt: "Help me create a risk management plan for my trades", icon: ShieldCheck },
                  { label: "Understand the market", prompt: "Explain the main factors that influence gold and forex markets", icon: Globe2 },
                ].map(({ label, prompt: starterPrompt, icon: StarterIcon }) =>
                  <button type="button" key={label} onClick={() => setPrompt(starterPrompt)} disabled={thinking}><StarterIcon size={17} strokeWidth={1.65}/><span>{label}</span><ArrowUpRight size={14}/></button>
                )}
              </div>
              {!guestMode && <div className="assistant-welcome-actions">
                <button className="ai-personalize-link" type="button" onClick={() => setAssistantFlowStep(0)}>Personalize my research <ChevronRight size={14}/></button>
                <span className="assistant-welcome-dot" />
                <button type="button" className="ai-personalize-link" onClick={() => setActiveTab("Tool library")}>Explore all tools <ArrowUpRight size={14}/></button>
              </div>}
              {guestMode && <div className="guest-workspace-welcome-note"><Sparkles size={15}/> Guest access includes two successful AI questions per UTC day. Other modules require sign-in and an eligible plan.</div>}
            </>}
          </div>
        ) : (
          <div className="messages">
            {messages.map((m, i) => (
              <div className={`chat-message ${m.role}`} key={i}>
                <span className="chat-role">{m.role === "user" ? "You" : "Trader World AI"}</span>
                {m.role === "user"
                  ? <div className="chat-body" style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>
                  : <div className="chat-body">
                      {i === typingIndex
                        ? <TypedMarkdown text={m.text} onTick={scrollTranscriptIfNearBottom} onDone={() => setTypingIndex(-1)} />
                        : <ChatMarkdown text={m.text} />}
                      {typeof m.meta==="string" && <small style={{display:"block",opacity:0.8,marginTop:8,overflowWrap:"anywhere"}}>{m.meta}</small>}
                      {i !== typingIndex && <div className="chat-msg-actions"><CopyButton text={m.text} /></div>}
                    </div>}
              </div>
            ))}
            {thinking && <div className="chat-message assistant"><span className="chat-role">Trader World AI</span><AssistantThinking /></div>}
          </div>
        )}
      </div>
      {isFreeAccount && (
        <div className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><strong>Free plan:</strong> {FREE_DAILY_AI_ANALYSES} AI analyses per day.</span>
            <span className="text-xs">{aiUsage?.limit === FREE_DAILY_AI_ANALYSES ? `${aiUsage.used}/${FREE_DAILY_AI_ANALYSES} used Â· ${aiUsage.remaining ?? Math.max(0, FREE_DAILY_AI_ANALYSES - aiUsage.used)} left` : "2 analyses per UTC day Â· Upgrade to Plus for full access"}</span>
          </div>
          <a href="/pricing" className="mt-1 inline-flex text-xs font-semibold underline underline-offset-2">View Plus plans</a>
        </div>
      )}
      {guestMode && <div className="guest-workspace-quota" aria-live="polite">
        <span><Sparkles size={14}/> Guest AI access</span>
        <strong>{guestAiQuota.remaining} of {GUEST_AI_LIMIT} questions left today</strong>
        {guestAiQuota.remaining <= 0 && <Link href="/register">Create an account to continue</Link>}
      </div>}
      <form className="assistant-composer" onSubmit={(e) => { e.preventDefault(); void ask(prompt); }}>
        {!guestMode && <label style={{display:"flex",gap:8,alignItems:"center",fontSize:12,padding:"4px 8px"}}>
          Module
          <select style={{maxWidth:"75%",background:"transparent",color:"inherit"}} value={assistantModule}
            disabled={thinking} onChange={e=>{
              const next=e.target.value;
              if(messages.length){setActiveChatId(crypto.randomUUID());setMessages([]);}
              setAssistantModule(next);setChatError("");setAiMeta("");
            }}>
            <option value="">Auto detect</option>
            {Object.entries(researchModules).map(([label,key])=><option key={key} value={key}>{label}</option>)}
          </select>
          {messages.length>0 && <small>Changing starts a new chat</small>}
        </label>}
        {moduleAccess?.hasActiveSubscription && aiDailyLimit !== null && (
          <div className="assistant-allowance-row">
            <span className="assistant-allowance-pill">
              <span className="assistant-allowance-dot" aria-hidden="true" />
              AI allowance <strong>{aiUsage?.used ?? 0} / {aiDailyLimit}</strong> today
            </span>
          </div>
        )}
        {assistantAttachment && <div className="assistant-attachment-chip"><span>{assistantAttachment.name}</span><button type="button" onClick={() => setAssistantAttachment(null)} aria-label="Remove attachment"><X size={13}/></button></div>}
        {!guestMode && <AssistantContextBar
          values={{ market: assistantMarketType, instrument: assistantInstrument, topic: assistantTopic, style: assistantStyle, experience: assistantExperience, capital: assistantCapital, risk: assistantRisk }}
          instrumentChoices={assistantInstrumentChoices}
          topics={assistantGoalChoices}
          styles={assistantStyleChoices.map((x) => ({ label: x.label, detail: x.detail }))}
          fromPassport={passportPrefilled}
          onChange={changeAssistantContext}
          onUsePassport={() => applyPassportContext(true)}
          onClear={clearAssistantContext}
          disabled={thinking}
        />}
        <div className="assistant-composer-row">
          <label className="assistant-attach-button" title="Attach a chart screenshot"><Plus size={19}/>
            <input type="file" accept=".png,.jpg,.jpeg,.webp" disabled={thinking || (guestMode && guestAiQuota.remaining <= 0)} onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setAttachmentError("");
              if (file && (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024)) {
                setAttachmentError("Attach a PNG, JPG or WebP image smaller than 4 MB.");
                e.target.value = ""; return;
              }
              setAssistantAttachment(file);
            }}/>
          </label>
          <textarea aria-label="Ask Trader World AI" placeholder={guestMode && guestAiQuota.remaining <= 0 ? "Today's two free questions have been used" : "Ask anything about markets, trading, brokers, or risk..."} value={prompt}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault(); e.currentTarget.form?.requestSubmit();
              }
            }}
            onChange={(e) => setPrompt(e.target.value)} minLength={3} maxLength={guestMode ? 3000 : 3900} rows={2} required disabled={guestMode && guestAiQuota.remaining <= 0}/>
          <button className="assistant-send-button" type="submit" disabled={thinking || prompt.trim().length < 3 || (guestMode && guestAiQuota.remaining <= 0)} aria-label="Send message"><Send size={17}/></button>
        </div>
        <div className="assistant-composer-footer"><span>Enter to send Â· Shift+Enter for a new line</span><span>{guestMode ? "Guest AI · limited daily access · no saved guest transcript" : (aiMeta || "Admin-configured AI Â· live prices, news and calendar")}</span></div>
      </form>
      {(chatError || attachmentError) && <p role="alert" className="ai-chat-error">{chatError || attachmentError}{chatQuotaReached && <> <a href="/pricing" className="font-semibold underline underline-offset-2">Upgrade to Plus</a></>}{chatTokenTopupRequired && chatCanBuyWalletCredits && <> <a href="/dashboard/credits-usage#wallet-credit-topup" className="font-semibold underline underline-offset-2">Buy wallet credits</a></>}</p>}
      <p className="assistant-disclaimer">For education and research. The AI receives live prices, headlines and calendar events with timestamps; always verify before trading.</p>
    </div>
  );
  return (
    <div
      className={`workspace ${preview ? "workspace-preview" : "workspace-full"} ${guestMode ? "workspace-guest-mode" : ""} ${mobileNavOpen ? "mobile-nav-open" : ""} ${activeTab === "AI assistant" ? "is-ai-assistant" : ""}`}
    >
      <WorkspaceSidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        activeTab={activeTab}
        guestMode={guestMode}
        profile={guestMode ? { name: "Guest workspace", plan: "Guest" } : (profile ? { name: profile.name, plan: profile.planLabel } : null)}
        navRef={(node) => { sidebarNavRef.current = node as HTMLElement | null; }}
        onSelect={(label) => {
          const normalized = label === "Help & resources" ? "Help" : label;
          if (!isModuleAccessible(normalized)) {
            setLockedModuleLabel(normalized);
            if (guestMode) setActiveTab("AI assistant");
            else if (label === "Subscriptions") setMenuCategory("account");
            else setActiveTab("Subscriptions");
            setMobileNavOpen(false);
            return;
          }
          if (label === "Subscriptions") setMenuCategory("account");
          setActiveTab(normalized);
          setError("");
          setMobileNavOpen(false);
        }}
        onCloseMobile={() => setMobileNavOpen(false)}
        selectedCategory={menuCategory}
        onCategoryChange={openCategory}
        onOpenPlans={() => { if (guestMode) window.location.assign("/pricing"); else setPlanModalOpen(true); }}
        recentChats={chatThreads.filter((thread) => thread.messages.length > 0).map((thread) => ({ id: thread.id, title: thread.title }))}
        activeChatId={activeChatId}
        onNewChat={() => { newConversation(); setActiveTab("AI assistant"); setMobileNavOpen(false); }}
        onOpenChat={(id) => { openConversation(id); setActiveTab("AI assistant"); setMobileNavOpen(false); }}
        onDeleteChat={(id) => {
          if (guestMode || thinking) return;
          const remaining = chatThreads.filter((thread) => thread.id !== id);
          setChatThreads(remaining);
          try { localStorage.setItem("twai-chat-threads", JSON.stringify(remaining)); } catch { /* storage optional */ }
          if (activeChatId === id) {
            const next = remaining[0];
            if (next) { setActiveChatId(next.id); setMessages(next.messages); setAssistantModule(next.messages.at(-1)?.moduleKey||""); }
            else { setActiveChatId(crypto.randomUUID()); setMessages([]); setAssistantModule(""); }
          }
        }}
      />
      <div className="workspace-body">
        <DashboardAmbient />
        <header className={`workspace-topbar dashboard-slide-topbar ${dashboardTopbarHidden ? "is-slide-hidden" : ""}`}>
          <div className="workspace-topbar-left">
            {!preview && (
              <SidebarCollapseButton
                collapsed={sidebarCollapsed}
                onToggle={() => setSidebarCollapsed((value) => !value)}
              />
            )}
            <span className="topbar-context">
              <button className="mobile-menu-trigger" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={19}/></button>
              <span className="muted">Trader World AI</span>
              <span className="breadcrumb">/</span>
              {/* TWAI TOPBAR PAGE PICKER REMOVED V12 */}
              <strong className="topbar-current-page">
                {activeTab === "Help" ? "Help & Support" : activeTab}
              </strong>
            </span>
          </div>
          <div className="workspace-topbar-actions">
            <button type="button" className="topbar-new-research" onClick={() => { newConversation(); setActiveTab("AI assistant"); }}><Plus size={16}/> <span>{guestMode ? "New chat" : "New research"}</span></button>
            {!guestMode && <><label className="sr-only" htmlFor="topbar-display-currency">Display currency</label>
            <select
              id="topbar-display-currency"
              className="topbar-currency-select"
              aria-label="Display currency"
              value={displayCurrency}
              onChange={(event) => {
                const next = event.target.value as DisplayCurrency;
                setDisplayCurrency(next);
                try { localStorage.setItem("twai-display-currency", next); } catch { /* preference storage is optional */ }
              }}
            >
              {displayCurrencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
            </select>
            {!preview && (
              <>
                <div className={`topbar-popover-anchor ${notificationsOpen ? "popover-is-open" : ""}`}>
                  <button
                    className={`topbar-icon-action ${notificationsOpen ? "is-active" : ""}`}
                    onClick={() => {
                      const nextOpen = !notificationsOpen;
                      setNotificationsOpen(nextOpen);
                      setProfileMenuOpen(false);
                      if (nextOpen) void refreshNotifications();
                    }}
                    aria-label={unreadNotificationCount > 0 ? `Notifications, ${unreadNotificationCount} unread` : "Notifications"}
                    aria-expanded={notificationsOpen}
                    title="Notifications"
                  >
                    <Bell size={18} />
                    {unreadNotificationCount > 0 && <span className="notification-dot" />}
                    {unreadNotificationCount > 0 && <span className="notification-count-badge">{unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}</span>}
                  </button>
                  {notificationsOpen && (
                    <section className="topbar-popover notification-popover" aria-label="Your notifications">
                      <div className="popover-heading">
                        <div><strong>Notifications</strong><small>{unreadNotificationCount ? `${unreadNotificationCount} unread update${unreadNotificationCount === 1 ? "" : "s"}` : "Your workspace updates"}</small></div>
                        <button className="popover-text-action" type="button" onClick={() => void handleMarkAllNotificationsRead()} disabled={markingAllNotificationsRead || unreadNotificationCount === 0}>
                          {markingAllNotificationsRead ? "Savingâ€¦" : "Mark all read"}
                        </button>
                      </div>
                      <div className="notification-list" aria-live="polite">
                        {notificationsLoading && notifications.length === 0 && <div className="notification-state">Loading your notificationsâ€¦</div>}
                        {!notificationsLoading && notifications.length === 0 && !notificationsError && <div className="notification-state"><strong>Youâ€™re all caught up</strong><span>Account, subscription and workspace updates will appear here.</span></div>}
                        {notifications.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            className={`notification-entry ${item.readAt ? "is-read" : "is-unread"}`}
                            onClick={() => void handleNotificationOpen(item)}
                          >
                            <span className="notification-entry-icon"><Bell size={15}/></span>
                            <span className="notification-entry-copy">
                              <strong>{item.title}</strong>
                              <span className="notification-entry-message">{item.message}</span>
                              <small>{item.senderLabel || "Trader Bridge"} Â· {formatNotificationTime(item.createdAt)}</small>
                            </span>
                            {!item.readAt && <span className="notification-unread-indicator" aria-label="Unread" />}
                          </button>
                        ))}
                      </div>
                      {notificationsError && <div className="notification-error" role="alert">{notificationsError}<button type="button" onClick={() => void refreshNotifications()}>Retry</button></div>}
                      <div className="popover-footer">Notifications are saved to your account and sync automatically.</div>
                    </section>
                  )}
                </div>
                <div className={`topbar-popover-anchor ${profileMenuOpen ? "popover-is-open" : ""}`}>
                  <button
                    className={`topbar-profile-action ${profileMenuOpen ? "is-active" : ""}`}
                    onClick={() => { const opening = !profileMenuOpen; setProfileMenuOpen(opening); setNotificationsOpen(false); if (opening) void refreshProfile().catch(() => undefined); }}
                    aria-expanded={profileMenuOpen}
                    aria-label="Open user profile"
                    title="Your profile"
                  >
                    <span className="topbar-avatar">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : (profile?.name ?? "Trader").slice(0,1).toUpperCase()}</span>
                    <span className="topbar-profile-copy"><strong>{profile?.name ?? "Trader"}</strong><small>View plans</small></span>
                    <ChevronDown size={15}/>
                  </button>
                  {profileMenuOpen && (
                    <section className="topbar-popover profile-popover">
                      <div className="profile-popover-header">
                        <span className="profile-popover-avatar">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : (profile?.name ?? "Trader").slice(0,1).toUpperCase()}</span>
                        <div><strong>{profile?.name ?? "Loading profile..."}</strong><small>{profile?.email ?? "Your account"}</small></div>
                      </div>
                      <div className="profile-detail-list">
                        <div><span>Account status</span><strong>{profile?.status ?? "Loading"}</strong></div>
                        <div><span>Current plan</span><strong>{getDisplayPlanLabel(profile?.planLabel)}</strong></div>
                        <div><span>Wallet credits</span><strong>{(profile?.credits ?? 0).toLocaleString()}</strong></div>
                      </div>
                      <button className="topbar-plan-link" onClick={() => { setPlanModalOpen(true); setProfileMenuOpen(false); }}><CreditCard size={15}/> View plans and upgrades <ArrowUpRight size={13}/></button>
                      <button className="profile-menu-link" onClick={() => { void refreshProfile().catch(() => undefined); setUserProfileOpen(true); setProfileMenuOpen(false); }}><UserRound size={16}/> Open profile <ArrowUpRight size={14}/></button>
                      <button className="profile-menu-link" onClick={() => { setActiveTab("Subscriptions"); setMenuCategory("account"); setProfileMenuOpen(false); }}><CreditCard size={16}/> Plans &amp; billing <ArrowUpRight size={14}/></button>
                      <button className="profile-menu-link" onClick={() => { setActiveTab("Help"); setProfileMenuOpen(false); }}><ShieldCheck size={16}/> Account &amp; settings <ArrowUpRight size={14}/></button>
                      <button className="profile-menu-link signout-link" onClick={async () => { try { const { logoutUser } = await import("@/services/auth"); await logoutUser(); } finally { window.location.assign("/login"); } }}><LogOut size={16}/> Sign out</button>
                    </section>
                  )}
                </div>
              </>
            )}
            </>}
            {guestMode && <div className="guest-topbar-auth"><Link href="/login">Sign in</Link><Link href="/register">Sign up</Link></div>}
            {onClose && (
              <button className="icon-button" onClick={onClose} aria-label="Close workspace"><X size={20} /></button>
            )}
          </div>
        </header>
        {!preview && (
          <button
            type="button"
            className="dashboard-topbar-slide-toggle"
            onClick={() => setDashboardTopbarHidden((hidden) => !hidden)}
            aria-label={dashboardTopbarHidden ? "Show dashboard top bar" : "Hide dashboard top bar"}
            title={dashboardTopbarHidden ? "Show top bar" : "Hide top bar"}
          >
            {dashboardTopbarHidden ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
        )}
        <WorkspaceSubnav
          category={menuCategory}
          activeTab={activeTab}
          onCategoryChange={openCategory}
          isLocked={(label) => (guestMode || Boolean(moduleAccess)) && !isModuleAccessible(label)}
          onLockedSelect={(label) => { setLockedModuleLabel(label); if (guestMode) setActiveTab("AI assistant"); }}
          onSelect={(label) => {
            if (!isModuleAccessible(label)) { setLockedModuleLabel(label); if (guestMode) setActiveTab("AI assistant"); return; }
            setActiveTab(label === "Help & resources" ? "Help" : label);
            setError("");
            setMobileNavOpen(false);
          }}
        />
        <div className="workspace-main">
          {activeTab === "Overview" ? (
            <FinanceOverview
              watchlist={watchlist}
              alertsCount={alerts.length}
              onWatchlistChange={setWatchlist}
              onNavigate={setActiveTab}
              onAsk={startAssistantResearch}
              selectedCurrency={displayCurrency}
            />
          ) : ["Trading News AI", "Economic Calendar", "Why Market Moving?", "Central Bank Intelligence", "News Impact Analyzer", "Daily Market Brief", "Chart & Strategy AI", "Calculators", "Account Auditor", "Risk Planner", "Pre-Trade Checklist", "AI Signal Analysis", "Help"].includes(activeTab) ? null : (
            <div className="workspace-title">
              <div>
                <p className="workspace-greeting">TRADER WORLD AI / WORKSPACE</p>
                <h2>
                  {activeTab === "AI assistant"
                    ? "Think it through, together."
                    : activeTab === "Help"
                      ? "Make yourself at home."
                      : `Your ${activeTab.toLowerCase()}.`}
                </h2>
              </div>
            </div>
          )}
          {activeTab !== "Overview" && (
          <DashboardPageRenderer page={activeTab}>
          {activeTab === "Tool library" && <ToolLibrary embedded onOpen={(label) => setActiveTab(label)} />}
          {alertBanner && (
            <div className="finance-panel" role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span><Bell size={15} /> {alertBanner}</span>
              <button type="button" className="finance-outline-button" onClick={() => setAlertBanner("")}>Dismiss</button>
            </div>
          )}
          {storageError && (
            <p role="status" className="form-error">
              {storageError}
            </p>
          )}
          {activeTab === "Watchlist" && (
            <LiveWatchlist
              selectedCurrency={displayCurrency}
              onSetAlert={(symbol) => { setAlertSymbol(symbol); setError(""); setAlertOpen(true); }}
              onOpenOverview={() => setActiveTab("Overview")}
              onAsk={startAssistantResearch}
              onRemoved={(symbol) => setWatchlist((w) => w.filter((x) => x !== symbol))}
            />
          )}
          {activeTab === "Trading News AI" && (
            <LiveNews
              onNavigate={setActiveTab}
              onAsk={startAssistantResearch}
            />
          )}
          {activeTab === "Economic Calendar" && (
            <LiveCalendar
              onNavigate={setActiveTab}
              onAsk={startAssistantResearch}
            />
          )}
          {activeTab === "Chart & Strategy AI" && <ChartAndStrategyAi selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "AI Signal Analysis" && <SignalAnalysisPage selectedCurrency={displayCurrency} />}
          {activeTab === "Calculators" && <Calculators selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "Account Auditor" && <AccountAuditor selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "Risk Planner" && <RiskPlanner selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "Pre-Trade Checklist" && <PreTradeChecklist selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "Why Market Moving?" && <WhyMarketMoving selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "Central Bank Intelligence" && <CentralBankIntelligence onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "News Impact Analyzer" && <NewsImpactAnalyzer selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "Daily Market Brief" && <DailyMarketBrief selectedCurrency={displayCurrency} onNavigate={setActiveTab} onAsk={startAssistantResearch} />}
          {activeTab === "Trader Passport" && <TraderPassportPanel />}
          {activeTab === "Broker comparison" && <BrokerComparisonLive />}
          {activeTab === "Prop firm comparison" && <PropFirmComparisonLive />}
          {activeTab === "AI assistant" && (
            <section className="panel assistant-standalone assistant-chat-page">
              <div className="ai-chat-actions"><strong><Sparkles size={16}/> AI workspace <button type="button" className="ai-model-pill ai-model-pill-button" onClick={() => setPlanModalOpen(true)} title="View plans and AI access">RESEARCH MODE</button></strong><div><label className="ai-chat-thread-control"><span className="sr-only">Recent conversations</span><select aria-label="Recent conversations" value={activeChatId} onChange={(e) => openConversation(e.target.value)} disabled={thinking}>{chatThreads.map((t) => <option value={t.id} key={t.id}>{t.title}</option>)}</select></label><button type="button" onClick={newConversation} disabled={thinking}><Plus size={15}/> New chat</button><button type="button" onClick={() => setActiveTab("Tool library")}><Search size={15}/> Explore tools</button></div></div>
              {assistant}
            </section>
          )}
          {activeTab === "Alerts" && (
            <section className="panel tool-panel">
              <div className="panel-heading">
                <h3>Price alerts</h3>
                <button
                  className="button button-primary button-small"
                  onClick={() => {
                    setAlertOpen(true);
                    setError("");
                  }}
                >
                  <Plus size={14} /> Create alert
                </button>
              </div>
              <p className="muted">
                Targets are saved to your account and checked against live prices (shown in {displayCurrency}) while this page is open.
              </p>
              {alertsError && <p className="form-error" role="alert">{alertsError}</p>}
              {!alertsLoaded && <p className="muted">Loading saved price alertsâ€¦</p>}
              <div className="saved-analysis-list-heading">
                <h4>Your saved alerts</h4>
                <label className="saved-analysis-search"><Search size={15} /><input aria-label="Search alerts" value={alertSearch} onChange={(event) => setAlertSearch(event.target.value)} placeholder="Search alerts" /></label>
              </div>
              {filteredAlerts.length ? (
                filteredAlerts.map((a) => {
                  const liveItem = live.ticker.find((entry) => entry.symbol === a.symbol);
                  const target = live.convert(a.price, a.currency ?? "USD");
                  const now = liveItem ? live.convert(liveItem.lastPrice, liveItem.priceUnit) : null;
                  const reached = target.ok && now?.ok && target.value != null && now.value != null && a.direction
                    ? (a.direction === "above" ? now.value >= target.value : now.value <= target.value) : false;
                  return (
                  <div className="saved-row" key={a.id}>
                    <Bell size={19} />
                    <div>
                      <strong>
                        {a.name || a.symbol} target: {formatNumber(target.value)} {target.unit}
                        {reached && <span className="tiny-ai" style={{ marginLeft: 8 }}>TARGET REACHED</span>}
                      </strong>
                      <small>
                        {now?.value != null ? `Live now ${formatNumber(now.value)} ${now.unit}` : "No live price for this symbol"}
                        {a.direction ? ` Â· alert when ${a.direction === "above" ? "price rises to" : "price falls to"} target` : ""}
                        {a.currency && a.currency !== displayCurrency ? ` Â· set in ${a.currency}` : ""}
                      </small>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={`Delete ${a.symbol} alert`}
                      onClick={async () => {
                        try {
                          await apiRequest(`/user/alerts/${encodeURIComponent(a.id)}`, { method: "DELETE" });
                          setAlerts((previous) => previous.filter((item) => item.id !== a.id));
                          setAlertsError("");
                        } catch (requestError) {
                          setAlertsError(requestError instanceof Error ? requestError.message : "Unable to delete this price alert.");
                        }
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  );
                })
              ) : (
                <div className="empty-state">
                  <Bell size={30} />
                  <h3>{alertSearch ? "No matching alerts" : "Let the market come to you."}</h3>
                  <p>{alertSearch ? "Try another search term." : "Create a price target to keep your research organized."}</p>
                </div>
              )}
            </section>
          )}
          {activeTab === "Saved analysis" && <SavedAnalysis />}
          {activeTab === "Journal" && (
            <section className="panel tool-panel">
              <h3>Your thinking, in one place.</h3>
              <p className="muted">
                Capture your research, decisions, and lessons. Entries sync to your account.
              </p>
              <form onSubmit={saveNote} className="journal-form">
                <label htmlFor="journal-note">New journal entry</label>
                <textarea
                  id="journal-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What are you seeing in the market today?"
                  maxLength={2000}
                  rows={5}
                  required
                  aria-describedby={error ? "journal-error" : undefined}
                />
                <div className="form-bottom">
                  <small className="muted">{note.length} / 2,000</small>
                  <button
                    className="button button-primary button-small"
                    type="submit"
                  >
                    <Plus size={15} /> Save entry
                  </button>
                </div>
                {error && (
                  <p id="journal-error" className="form-error" role="alert">
                    {error}
                  </p>
                )}
              </form>
              <div className="saved-analysis-list-heading">
                <h4>Your journal entries</h4>
                <label className="saved-analysis-search"><Search size={15} /><input aria-label="Search journal" value={journalSearch} onChange={(event) => setJournalSearch(event.target.value)} placeholder="Search journal" /></label>
              </div>
              {filteredJournalEntries.length ? (
                filteredJournalEntries.map((n) => (
                  <article key={n.id} className="journal-entry">
                    <div>
                      <time dateTime={n.date}>
                        {new Date(n.date).toLocaleString()}
                      </time>
                      <button
                        className="icon-button"
                        aria-label="Delete journal entry"
                        onClick={() =>
                          void removeJournalEntry(n.id)
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <p>{n.text}</p>
                  </article>
                ))
              ) : (
                <p className="empty-state">
                  {journalSearch ? "No matching journal entries. Try another search term." : "Your next insight starts with a note."}
                </p>
              )}
            </section>
          )}
          {activeTab === "Subscriptions" && (
            <SubscriptionCenter moduleAccess={moduleAccess} walletCredits={profile?.credits ?? 0} />
          )}
          {activeTab === "Help" && <SupportCenter />}
          {!builtTabs.includes(activeTab) && (
            <section className="module-placeholder glass-panel">
              <div className="module-placeholder-icon"><Sparkles size={23}/></div>
              <span className="workspace-greeting">TRADER WORLD AI MODULE</span>
              <h3>{activeTab}</h3>
              <p>This module is part of your Trader World workspace. Its dedicated interactive screens will be added in the upcoming module updates. For now, explore the dashboard, watchlist, AI assistant, alerts and journal.</p>
              <div className="module-placeholder-actions">
                <button className="button button-primary button-small" onClick={() => setActiveTab("Overview")}>Back to overview <ArrowUpRight size={14}/></button>
                <span className="module-demo-note"><span/> Frontend demo Â· No API connected</span>
              </div>
            </section>
          )}
          </DashboardPageRenderer>
          )}
          <div className="workspace-footnote">
            <Check size={12} /> A calmer space to think.{" "}
            <span>Research tools, not financial advice.</span>
          </div>
        </div>
      </div>
      {lockedModuleLabel && (
        <div className="subscription-lock-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLockedModuleLabel(null); }}>
          <section className="subscription-lock-dialog" role="dialog" aria-modal="true" aria-labelledby="subscription-lock-title">
            <button type="button" className="subscription-lock-close" aria-label="Close" onClick={() => setLockedModuleLabel(null)}><X size={18} /></button>
            <span className="subscription-lock-icon"><LockKeyhole size={22} /></span>
            <p className="subscription-lock-eyebrow">PACKAGE ACCESS</p>
            <h2 id="subscription-lock-title">{lockedModuleLabel} is locked</h2>
            <p>{guestMode ? "This workspace module is available after sign-in. Create an account and choose a package that includes this feature." : "This menu item is not included in your current package. Choose a package that includes this module to unlock it."}</p>
            {!guestMode && moduleAccess?.planName && <small>Current package: {moduleAccess.planName}{moduleAccess.expiresAt ? ` Â· expires ${new Date(moduleAccess.expiresAt).toLocaleDateString()}` : ""}</small>}
            <div className="subscription-lock-actions">
              {guestMode ? <><Link className="button button-primary" href="/login">Sign in</Link><Link className="button button-secondary" href="/register">Sign up</Link><Link className="button button-secondary" href="/pricing">View plans</Link></> : <><button type="button" className="button button-primary" onClick={() => { setLockedModuleLabel(null); setActiveTab("Subscriptions"); }}>View subscription options</button><button type="button" className="button button-secondary" onClick={() => setLockedModuleLabel(null)}>Not now</button></>}
            </div>
          </section>
        </div>
      )}
      {!guestMode && !preview && (!moduleAccess || isModuleAccessible("AI assistant")) && (
        <div className="floating-ai-root">
          {floatingAiOpen && (
            <section className="floating-ai-window panel" aria-label="Ask Trader World AI">
              <div className="floating-ai-heading">
                <span className="gradient-icon"><Sparkles size={19}/></span>
                <div><strong>Ask Trader World AI</strong><small>Your research companion</small></div>
                <button className="icon-button" aria-label="Close AI assistant" onClick={() => setFloatingAiOpen(false)}><X size={17}/></button>
              </div>
              {assistant}
            </section>
          )}
          <button className="floating-ai-trigger" onClick={() => setFloatingAiOpen((v) => !v)} aria-expanded={floatingAiOpen}>
            <Sparkles size={19}/><span>{floatingAiOpen ? "Close assistant" : "Ask AI"}</span>
          </button>
        </div>
      )}
      {alertOpen && (
        <Modal title="Create a price alert" onClose={() => { setAlertOpen(false); setAlertSymbol(""); }}>
          <p className="muted">
            Pick an instrument and enter your target in {displayCurrency}. It is compared with the live price (also in {displayCurrency}).
          </p>
          <form onSubmit={saveAlert} className="stack-form">
            <label htmlFor="alert-symbol">Instrument</label>
            <select id="alert-symbol" name="symbol" value={alertSymbol || live.ticker[0]?.symbol || ""} onChange={(event) => setAlertSymbol(event.target.value)} required>
              {live.ticker.length === 0 && <option value="">Loading live instrumentsâ€¦</option>}
              {live.ticker.map((item) => {
                const price = live.convert(item.lastPrice, item.priceUnit);
                return <option key={item.id} value={item.symbol}>{item.name || item.symbol} ({item.symbol}){price.value != null ? ` Â· ${formatNumber(price.value)} ${price.unit}` : ""}</option>;
              })}
            </select>
            <label htmlFor="alert-price">Target price ({displayCurrency})</label>
            <input
              id="alert-price"
              name="price"
              type="number"
              step="any"
              min="0.00001"
              placeholder={(() => { const item = live.ticker.find((entry) => entry.symbol === (alertSymbol || live.ticker[0]?.symbol)); const v = item ? live.convert(item.lastPrice, item.priceUnit).value : null; return v != null ? String(Number(v.toFixed(4))) : "Target price"; })()}
              required
              autoFocus
            />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="button button-primary">
              Save price target
              <Check size={16} />
            </button>
          </form>
        </Modal>
      )}
      <PlanSelectionModal
        open={planModalOpen}
        currentPlan={getDisplayPlanLabel(moduleAccess?.planName || profile?.planLabel)}
        onClose={() => setPlanModalOpen(false)}
      />
      <UserProfileModal
        open={userProfileOpen}
        profile={profile}
        onClose={() => setUserProfileOpen(false)}
        onUpdated={(updated) => setProfile(updated)}
        required={Boolean(profile && !(profile.name?.trim() && profile.phone?.trim() && profile.whatsappNumber?.trim() && profile.career?.trim() && profile.country?.trim()))}
      />
    </div>
  );
}


