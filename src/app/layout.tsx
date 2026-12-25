import type { Metadata } from "next";
import "./globals.css";
import "./ai-first.css";
import "./obsidian-glass.css";
import "./theme-switch.css";
import "./dashboard-glass.css";
import "./intelligence-dashboard.css";
import "./clean-public-theme.css";
import "./twai-unified-ui.css";
import "./premium-dashboard.css";
import "./finance-reference.css";
import "./reference-palette-fix.css";
import "./bw-normalize.css";
import "./bw-theme.css";
import "./dashboard-market-colors-v15.css";
import "./ai-chat-professional-v16.css";
import "./analysis-dark-contrast-fix-v9.css";
import "./twai-full-black-fix.css";
import "./twai-chart-cover-v2.css";

import "./twai-dark-input-fix.css";
import "./twai-public-auth-contrast-v4.css";
import "./twai-pricing-billing-contrast-v5.css";
import "./twai-dashboard-subnav-dark-fix-v6.css";
import "./twai-markets-group-dropdown-v7.css";import "./twai-sidebar-black-collapse-v10.css";
import "./twai-global-sidebar-black-v11.css";
import "./twai-collapsed-icon-rail-v12.css";
import "./twai-overlay-fix-v13.css";
import "./twai-topbar-toggle-verified-v4.css";
import "./twai-topbar-toggle-v5.css";
import "./twai-auth-gate-modal.css";
import "./twai-dashboard-brand-loading-fix.css";
import "./public-navbar-logo-fix.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PublicSiteNavbar } from "@/components/public-site-shell";
import "./trader-bridge-ask-ai-polish.css";
import "./twai-notifications-connected.css";
import "./assistant-pair-chat-layout-v17.css";
import "./assistant-pair-chart-pin-v18.css";
import "./assistant-chat-sticky-chart-context-v19.css";
import "./assistant-chat-composer-viewport-v20.css";
import "./twai-markets-dropdown-layer-v9.css";
import "./apple-global-design-system-v1.css";
import "./twai-mobile-dashboard-final-v21.css";
export const metadata: Metadata = {
  title: "Trader Bridge Ã¢â‚¬â€ Clearer Market Thinking",
  description: "A calm trading research workspace with AI assistance, risk tools, and market intelligence.",
  icons: { icon: '/favicon.svg' },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { localStorage.setItem('twai-color-theme', 'dark'); } catch (e) {} document.documentElement.dataset.theme = 'dark'; document.documentElement.style.colorScheme = 'dark';` }} />
      </head>
      <body><ThemeProvider><PublicSiteNavbar />{children}</ThemeProvider></body>
    </html>
  );
}






import "./trader-bridge-reference-layout.css";

import "./guest-dashboard-entry.css";

import "./assistant-composer-compact-v22.css";

import "./assistant-pinned-chart-dock-v23.css";
