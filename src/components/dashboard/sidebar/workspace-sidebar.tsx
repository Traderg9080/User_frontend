"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefCallback } from "react";
import { createPortal } from "react-dom";
import { getMoreMenuPosition, type MoreMenuPosition } from "./sidebar-more-position";
import "./sidebar-more-popup.css";
import {
  BookOpen, BookMarked, LayoutDashboard, UserRound, Star, Sparkles, Bell, PanelLeftClose, PanelLeftOpen,
  ChartNoAxesCombined, Calculator, FileSearch, ShieldCheck, ClipboardCheck,
  Building2, Users, Newspaper, CalendarDays, Landmark, WalletCards,
  CreditCard, Vote, CircleHelp, ChevronDown, ChevronRight, X, MoreHorizontal,
  type LucideIcon, Plus, MessageSquare, Trash2, Settings, Home, Compass,
} from "lucide-react";
import { Brand } from "../../ui";

export const workspaceNav = [
  { group: "PERSONAL WORKSPACE", label: "AI assistant", icon: Sparkles },
  { group: "PERSONAL WORKSPACE", label: "Tool library", icon: LayoutDashboard },
  { group: "PERSONAL WORKSPACE", label: "Overview", icon: LayoutDashboard },
  { group: "PERSONAL WORKSPACE", label: "Trader Passport", icon: UserRound },
  { group: "PERSONAL WORKSPACE", label: "Watchlist", icon: Star },
  { group: "PERSONAL WORKSPACE", label: "Alerts", icon: Bell },
  { group: "PERSONAL WORKSPACE", label: "Journal", icon: BookOpen },
  { group: "PERSONAL WORKSPACE", label: "Saved analysis", icon: BookMarked },
  { group: "ANALYSIS & RISK", label: "Chart & Strategy AI", icon: ChartNoAxesCombined },
  { group: "ANALYSIS & RISK", label: "Calculators", icon: Calculator },
  { group: "ANALYSIS & RISK", label: "Account Auditor", icon: FileSearch },
  { group: "ANALYSIS & RISK", label: "Risk Planner", icon: ShieldCheck },
  { group: "ANALYSIS & RISK", label: "Pre-Trade Checklist", icon: ClipboardCheck },
  { group: "ANALYSIS & RISK", label: "AI Signal Analysis", icon: ChartNoAxesCombined },
  { group: "DISCOVERY", label: "Broker comparison", icon: Building2 },
  { group: "DISCOVERY", label: "Prop firm comparison", icon: Users },
  { group: "MARKET INTELLIGENCE", label: "Trading News AI", icon: Newspaper },
  { group: "MARKET INTELLIGENCE", label: "Economic Calendar", icon: CalendarDays },
  { group: "MARKET INTELLIGENCE", label: "Why Market Moving?", icon: ChartNoAxesCombined },
  { group: "MARKET INTELLIGENCE", label: "Central Bank Intelligence", icon: Landmark },
  { group: "MARKET INTELLIGENCE", label: "News Impact Analyzer", icon: FileSearch },
  { group: "MARKET INTELLIGENCE", label: "Daily Market Brief", icon: Newspaper },
  { group: "ACCOUNT", label: "Credits & Usage", icon: WalletCards },
  { group: "ACCOUNT", label: "Subscriptions", icon: CreditCard },
  { group: "ACCOUNT", label: "Polls & Voting", icon: Vote },
  { group: "ACCOUNT", label: "Help & resources", icon: CircleHelp },
] satisfies WorkspaceNavItem[];

export type WorkspaceNavItem = {
  group: string;
  label: string;
  icon: LucideIcon;
};

type ProfileSummary = {
  name?: string | null;
  plan?: string | null;
} | null;

type WorkspaceSidebarProps = {
  collapsed: boolean;
  mobileOpen: boolean;
  activeTab: string;
  guestMode?: boolean;
  profile: ProfileSummary;
  navRef: RefCallback<HTMLElement>;
  onSelect: (label: string) => void;
  onCloseMobile: () => void;
  recentChats: { id: string; title: string }[];
  activeChatId: string;
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  /** The category whose pages are shown in the bar under the top navigation. */
  selectedCategory: SidebarCategory;
  onCategoryChange: (category: SidebarCategory) => void;
  onOpenPlans: () => void;
};

export type SidebarCategory = "workspace" | "analysis" | "markets" | "account";

export const sidebarCategories: {
  id: SidebarCategory;
  label: string;
  description: string;
  icon: LucideIcon;
  groups: string[];
}[] = [
  { id: "workspace", label: "Workspace", description: "Your everyday tools", icon: LayoutDashboard, groups: ["PERSONAL WORKSPACE"] },
  { id: "analysis", label: "Analysis", description: "Charts, strategy and risk", icon: ChartNoAxesCombined, groups: ["ANALYSIS & RISK"] },
  { id: "markets", label: "Markets", description: "Discovery and intelligence", icon: Newspaper, groups: ["DISCOVERY", "MARKET INTELLIGENCE"] },
  { id: "account", label: "Account", description: "Plan, credits and settings", icon: WalletCards, groups: ["ACCOUNT"] },
];

export function categoryForTab(label: string): SidebarCategory {
  if (label === "Help") return "account";
  const group = workspaceNav.find((item) => item.label === label)?.group;
  if (group === "ANALYSIS & RISK") return "analysis";
  if (group === "DISCOVERY" || group === "MARKET INTELLIGENCE") return "markets";
  if (group === "ACCOUNT") return "account";
  return "workspace";
}

function SidebarNavigationButton({
  item, active, onSelect,
}: { item: WorkspaceNavItem; active: boolean; onSelect: (label: string) => void }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      title={item.label}
      className={active ? "active" : ""}
      onClick={() => onSelect(item.label)}
    >
      <Icon size={17} />
      <span>{item.label}</span>
      {item.label === "AI assistant" && <span className="tiny-ai">AI</span>}
    </button>
  );
}

function SidebarHelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="sidebar-help-support" onClick={onClick} title="Help & support">
      <CircleHelp size={15} />
      <span>Help &amp; Support</span>
    </button>
  );
}

function SidebarMobileCloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="sidebar-close" aria-label="Close menu" onClick={onClick}>
      <X size={18} />
    </button>
  );
}

function SidebarProfileSummary({ profile, onOpenPlans }: { profile: ProfileSummary; onOpenPlans: () => void }) {
  const name = profile?.name || "Your workspace";
  return (
    <button type="button" className="profile sidebar-plan-trigger" onClick={onOpenPlans} title="View available plans" aria-label="View available plans">
      <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>
      <div>
        <strong>{name}</strong>
        <small>View plans</small>
      </div>
      <ChevronDown size={14} />
    </button>
  );
}

export function WorkspaceSidebar({
  collapsed, mobileOpen, activeTab, guestMode = false, profile, navRef,
  onSelect, onCloseMobile, recentChats, activeChatId,
  onNewChat, onOpenChat, onDeleteChat, selectedCategory, onCategoryChange, onOpenPlans,
}: WorkspaceSidebarProps) {
  // TWAI RECENT CHAT BEHAVIOR V11: collapsed by default and after navigation.
  const [recentOpen, setRecentOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [morePosition, setMorePosition] = useState<MoreMenuPosition | null>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuId = useId();
  const compactRail = collapsed && !mobileOpen;
  void navRef; // page links now live in the bar under the top navigation (WorkspaceSubnav)

  // Close stale popups when the sidebar changes mode or navigation changes.
  useEffect(() => { setMoreOpen(false); }, [collapsed, mobileOpen, activeTab]);

  // A body portal avoids being clipped by the collapsed sidebar's scroll container.
  useLayoutEffect(() => {
    if (!moreOpen) { setMorePosition(null); return; }
    function updatePosition() {
      const trigger = moreTriggerRef.current;
      if (!trigger) return;
      const bounds = trigger.getBoundingClientRect();
      const railRight = trigger.closest("aside")?.getBoundingClientRect().right ?? bounds.right;
      setMorePosition(getMoreMenuPosition(bounds, railRight, window.innerWidth, window.innerHeight, compactRail && window.innerWidth > 760));
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      viewport?.removeEventListener("resize", updatePosition);
    };
  }, [moreOpen, compactRail]);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !moreMenuRef.current?.contains(target) && !moreTriggerRef.current?.contains(target)) {
        setMoreOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMoreOpen(false);
        moreTriggerRef.current?.focus();
      }
    };
    const focusFrame = window.requestAnimationFrame(() => moreMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  return (
    <>
      <button className="sidebar-scrim" aria-label="Close navigation" onClick={onCloseMobile} />
      <aside className={`workspace-sidebar ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
        {/* A — brand / logo */}
        <div className="sidebar-brand-row">
          <Brand compact={collapsed && !mobileOpen} />
          <SidebarMobileCloseButton onClick={onCloseMobile} />
        </div>

        <button
          type="button"
          className="sidebar-new-chat"
          onClick={() => { setRecentOpen(false); onNewChat(); }}
          title="New chat"
        >
          <Plus size={17} aria-hidden="true" />
          <span>New chat</span>
        </button>

        {/* Category buttons: the pages of the chosen category appear in the bar under the top navigation */}
        <div className="sidebar-category-shortcuts" aria-label="Workspace categories">
          {sidebarCategories.map((item) => {
            const Icon = item.icon;
            const selected = selectedCategory === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-category-shortcut ${selected ? "is-selected" : ""}`}
                aria-pressed={selected}
                title={item.description}
                onClick={() => { onCategoryChange(item.id); setRecentOpen(false); }}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* D — saved chat history */}
        {!guestMode && <section className="sidebar-history-section">
          <button
            type="button"
            className="sidebar-history-heading"
            aria-expanded={recentOpen}
            onClick={() => setRecentOpen((current) => !current)}
          >
            <MessageSquare size={15} />
            <span>Recent Chats</span>
            <span className="sidebar-history-count">{recentChats.length}</span>
            <ChevronDown size={14} className={recentOpen ? "is-open" : ""} />
          </button>

          {recentOpen && !collapsed && (
            <div className="sidebar-history-list">
              {recentChats.length === 0 ? (
                <p className="sidebar-recent-empty">Your saved conversations will appear here.</p>
              ) : recentChats.map((chat) => (
                <div className={`sidebar-chat-row ${chat.id === activeChatId ? "active" : ""}`} key={chat.id}>
                  <button
                    type="button"
                    className="sidebar-chat-open"
                    onClick={() => { setRecentOpen(false); onOpenChat(chat.id); }}
                    title={chat.title || "New conversation"}
                  >
                    <MessageSquare size={13} />
                    <span>{chat.title || "New conversation"}</span>
                  </button>
                  <button
                    type="button"
                    className="sidebar-chat-delete"
                    aria-label={`Delete ${chat.title || "conversation"}`}
                    title="Delete chat"
                    onClick={() => onDeleteChat(chat.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>}

        {/* Compact footer — help/support and existing profile details */}
        <div className="sidebar-bottom">
          <SidebarHelpButton onClick={() => onSelect("Help & resources")} />

          {/* More is deliberately placed below Help & Support, matching the dashboard footer hierarchy. */}
          <div className="sidebar-more-wrap sidebar-more-wrap-bottom">
            <button
              type="button"
              ref={moreTriggerRef}
              className={`sidebar-more-button${moreOpen ? " is-open" : ""}`}
              title="More workspace pages"
              aria-label="More workspace pages"
              aria-haspopup="menu"
              aria-controls={moreOpen ? moreMenuId : undefined}
              aria-expanded={moreOpen}
              onClick={() => { setMoreOpen((open) => !open); setRecentOpen(false); }}
            >
              <MoreHorizontal size={17} />
              <span>More</span>
              <ChevronDown size={14} className={moreOpen ? "is-open" : ""} />
            </button>
            {moreOpen && morePosition && createPortal(
              <div className="sidebar-more-popup" id={moreMenuId} ref={moreMenuRef} style={morePosition} role="menu" aria-label="More workspace pages"
                onKeyDown={(event) => {
                  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
                  if (!items.length) return;
                  const current = items.indexOf(document.activeElement as HTMLElement);
                  let next: number;
                  if (event.key === "ArrowDown") next = (current + 1) % items.length;
                  else if (event.key === "ArrowUp") next = current <= 0 ? items.length - 1 : current - 1;
                  else if (event.key === "Home") next = 0;
                  else if (event.key === "End") next = items.length - 1;
                  else if (event.key === "Tab") { setMoreOpen(false); return; }
                  else return;
                  event.preventDefault();
                  items[next]?.focus();
                }}>

                {[
                  { label: "Home", target: guestMode ? "AI assistant" : "Overview", icon: Home },
                  { label: "Learn", target: "Tool library", icon: BookOpen },
                  { label: "Tools", target: "Tool library", icon: Compass },
                  { label: "Markets", target: "Overview", icon: ChartNoAxesCombined },
                  { label: "Watchlist", target: "Watchlist", icon: Star },
                  { label: "News", target: "Trading News AI", icon: Newspaper },
                  { label: "Settings", target: "Trader Passport", icon: Settings },
                ].map(({ label, target, icon: Icon }) => (
                  <button key={label} type="button" role="menuitem" onClick={() => { setMoreOpen(false); onSelect(target); }}>
                    <Icon size={15} /><span>{label}</span>
                  </button>
                ))}
                <div className="sidebar-more-divider" />
                {guestMode ? (
                  <a role="menuitem" href="/pricing" onClick={() => setMoreOpen(false)}>
                    <CreditCard size={15} /><span>Subscription plans</span>
                  </a>
                ) : (
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); onSelect("Subscriptions"); }}>
                    <CreditCard size={15} /><span>Subscription plans</span>
                  </button>
                )}
                <a role="menuitem" href="/pricing" onClick={() => setMoreOpen(false)}>
                  <CreditCard size={15} /><span>Plans &amp; Pricing</span>
                </a>
                <a role="menuitem" href="/tools" onClick={() => setMoreOpen(false)}>
                  <Compass size={15} /><span>Explore tools</span>
                </a>
                <a role="menuitem" href="/contact" onClick={() => setMoreOpen(false)}>
                  <CircleHelp size={15} /><span>Contact &amp; Support</span>
                </a>
              </div>, document.body
            )}
          </div>

          <SidebarProfileSummary profile={profile} onOpenPlans={onOpenPlans} />
        </div>
      </aside>
    </>
  );
}

export function SidebarCollapseButton({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="sidebar-toggle"
      onClick={onToggle}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-expanded={!collapsed}
      title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
    >
      {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
    </button>
  );
}

