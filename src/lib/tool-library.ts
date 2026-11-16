/** One canonical directory for the original dashboard's routable modules. */
export type ToolCategory =
  | "AI Assistant"
  | "Market Intelligence"
  | "Trading Analysis"
  | "Brokers & Prop Firms"
  | "Risk Management"
  | "Personal Workspace";

export type ToolDefinition = {
  label: string;
  slug: string;
  category: ToolCategory;
  description: string;
  icon: string;
  status?: "demo";
};

export const toolCategories: Array<"All tools" | ToolCategory> = [
  "All tools", "AI Assistant", "Market Intelligence", "Trading Analysis",
  "Brokers & Prop Firms", "Risk Management", "Personal Workspace",
];

export const toolLibrary: ToolDefinition[] = [
  { label: "AI assistant", slug: "ai", category: "AI Assistant", description: "Research markets and ask trading questions in natural language.", icon: "sparkles" },
  { label: "Chart & Strategy AI", slug: "chart-strategy-ai", category: "Trading Analysis", description: "Explore chart patterns and test your trading ideas.", icon: "chart" },
  { label: "Why Market Moving?", slug: "why-market-moving", category: "Market Intelligence", description: "Explore the potential drivers behind price movements.", icon: "activity" },
  { label: "Daily Market Brief", slug: "daily-market-brief", category: "Market Intelligence", description: "Keep an organized daily research routine.", icon: "newspaper" },
  { label: "Trading News AI", slug: "trading-news-ai", category: "Market Intelligence", description: "Review market news through a research lens.", icon: "newspaper" },
  { label: "Economic Calendar", slug: "economic-calendar", category: "Market Intelligence", description: "Prepare for upcoming economic events.", icon: "calendar" },
  { label: "Central Bank Intelligence", slug: "central-bank-intelligence", category: "Market Intelligence", description: "Track the themes that shape monetary policy.", icon: "landmark" },
  { label: "News Impact Analyzer", slug: "news-impact-analyzer", category: "Market Intelligence", description: "Assess how news may affect different instruments.", icon: "file-search" },
  { label: "Broker comparison", slug: "broker-comparison", category: "Brokers & Prop Firms", description: "Compare broker requirements and trading conditions.", icon: "building" },
  { label: "Prop firm comparison", slug: "prop-firm-comparison", category: "Brokers & Prop Firms", description: "Review evaluation models and account conditions.", icon: "users" },
  { label: "Calculators", slug: "calculators", category: "Risk Management", description: "Work through position sizing and trading calculations.", icon: "calculator" },
  { label: "Risk Planner", slug: "risk-planner", category: "Risk Management", description: "Plan the risk for your next trading decision.", icon: "shield" },
  { label: "Pre-Trade Checklist", slug: "pre-trade-checklist", category: "Risk Management", description: "Review your setup before entering a position.", icon: "check" },
  { label: "Account Auditor", slug: "account-auditor", category: "Risk Management", description: "Review trading-account patterns and habits.", icon: "file-search" },
  { label: "Trader Passport", slug: "trader-passport", category: "Personal Workspace", description: "Keep your trading profile and preferences together.", icon: "id" },
  { label: "Watchlist", slug: "watchlist", category: "Personal Workspace", description: "Save instruments you want to revisit.", icon: "star" },
  { label: "Journal", slug: "journal", category: "Personal Workspace", description: "Capture decisions, observations, and lessons.", icon: "book" },
  { label: "Saved analysis", slug: "saved-analysis", category: "Personal Workspace", description: "Revisit notes and previous research.", icon: "bookmark" },
  { label: "Alerts", slug: "alerts", category: "Personal Workspace", description: "Save price targets; live monitoring needs a market feed.", icon: "bell" },
  { label: "Polls & Voting", slug: "polls-voting", category: "Personal Workspace", description: "Explore community and voting workflows.", icon: "users" },
  { label: "Credits & Usage", slug: "credits-usage", category: "Personal Workspace", description: "Review your account usage overview.", icon: "wallet" },
  { label: "Subscriptions", slug: "subscriptions", category: "Personal Workspace", description: "Review available workspace plans.", icon: "credit-card" },
  { label: "Help & resources", slug: "help-resources", category: "Personal Workspace", description: "Find help and product guidance.", icon: "help" },
  { label: "Overview", slug: "overview", category: "Personal Workspace", description: "See your example market workspace at a glance.", icon: "grid" },
];

export function toolPath(tool: ToolDefinition) {
  return `/dashboard/${tool.slug}`;
}
