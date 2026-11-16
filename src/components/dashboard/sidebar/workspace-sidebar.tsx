"use client";

import { useEffect, useState, type RefCallback, useRef} from "react";
import {
  BookOpen, BookMarked, LayoutDashboard, UserRound, Star, Sparkles, Bell, PanelLeftClose, PanelLeftOpen,
  ChartNoAxesCombined, Calculator, FileSearch, ShieldCheck, ClipboardCheck,
  Building2, Users, Newspaper, CalendarDays, Landmark, WalletCards,
  CreditCard, Vote, CircleHelp, ChevronDown, ChevronRight, X,
  type LucideIcon, Plus, MessageSquare, Trash2,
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
  profile: ProfileSummary;
  navRef: RefCallback<HTMLElement>;
  onSelect: (label: string) => void;
  onCloseMobile: () => void;
  recentChats: { id: string; title: string }[];
  activeChatId: string;
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
};

type SidebarCategory = "workspace" | "analysis" | "markets" | "account";

const sidebarCategories: {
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

function categoryForTab(label: string): SidebarCategory {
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

function SidebarProfileSummary({ profile }: { profile: ProfileSummary }) {
  const name = profile?.name || "Your workspace";
  const plan = profile?.plan?.startsWith("Custom package")
    ? "Custom package"
    : `${profile?.plan || "Starter"} plan`;
  return (
    <div className="profile">
      <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>
      <div>
        <strong>{name}</strong>
        <small>{plan}</small>
      </div>
      <ChevronDown size={14} />
    </div>
  );
}

export function WorkspaceSidebar({
  collapsed, mobileOpen, activeTab, profile, navRef,
  onSelect, onCloseMobile, recentChats, activeChatId,
  onNewChat, onOpenChat, onDeleteChat,
}: WorkspaceSidebarProps) {
  const [selectedCategory, setSelectedCategory] = useState<SidebarCategory>(() => categoryForTab(activeTab));
  // TWAI RECENT CHAT BEHAVIOR V11: collapsed by default and after navigation.
  const [recentOpen, setRecentOpen] = useState(false);
  const categoryLinksRef = useRef<HTMLElement | null>(null);

  // Reset the selected category list whenever the mobile drawer opens or
  // the category changes, rather than retaining its previous scroll offset.
  useEffect(() => {
    if (!mobileOpen) return;
    const node = categoryLinksRef.current;
    if (!node) return;
    node.scrollTop = 0;
    node.scrollLeft = 0;
  }, [mobileOpen, selectedCategory]);

  useEffect(() => {
    setSelectedCategory(categoryForTab(activeTab));
  }, [activeTab]);

  const category = sidebarCategories.find((item) => item.id === selectedCategory) ?? sidebarCategories[0];

  return (
    <>
      <button className="sidebar-scrim" aria-label="Close navigation" onClick={onCloseMobile} />
      <aside className={`workspace-sidebar ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
        {/* A — brand / logo */}
        <div className="sidebar-brand-row">
          <Brand />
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

        {/* B — four quick category buttons */}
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
                onClick={() => { setSelectedCategory(item.id); setRecentOpen(false); }}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* C — selected category shows all links belonging to it */}
        <section className="sidebar-content-panel" aria-label={`${category.label} navigation`}>
          <div className="sidebar-content-heading">
            <div>
              <span>YOUR MENU</span>
              <strong>{category.label}</strong>
            </div>
            <span className="sidebar-link-count">
              {workspaceNav.filter((item) => category.groups.includes(item.group)).length}
            </span>
          </div>
          <nav
            ref={(node) => {
            categoryLinksRef.current = node;
            navRef(node);
            if (node && mobileOpen) node.scrollTop = 0;
          }}
            aria-label={`${category.label} pages`}
            className="sidebar-category-links"
          >
            {category.groups.map((group) => (
              <section className="sidebar-link-group" key={group}>
                {category.groups.length > 1 && (
                  <div className="sidebar-group-label">{group}</div>
                )}
                {workspaceNav.filter((item) => item.group === group).map((item) => (
                  <div className="sidebar-nav-item" key={item.label}>
                    <SidebarNavigationButton
                      item={item}
                      active={activeTab === item.label}
                      onSelect={(label) => { setRecentOpen(false); onSelect(label); }}
                    />
                  </div>
                ))}
              </section>
            ))}
          </nav>
        </section>

        {/* D — saved chat history */}
        <section className="sidebar-history-section">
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
        </section>

        {/* Compact footer — help/support and existing profile details */}
        <div className="sidebar-bottom">
          <SidebarHelpButton onClick={() => onSelect("Help & resources")} />
          <span className="demo-label"><span /> DEMO DATA · NOT LIVE</span>
          <SidebarProfileSummary profile={profile} />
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
