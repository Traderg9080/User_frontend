import type { Metadata } from "next";
import "./globals.css";
import "./ai-first.css";
import "./obsidian-glass.css";
import "./theme-switch.css";
import "./dashboard-glass.css";
import "./intelligence-dashboard.css";
import "./clean-public-theme.css";
import "./twai-unified-ui.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PublicSiteNavbar } from "@/components/public-site-shell";
export const metadata: Metadata = {
  title: "Trader World AI â€” Clearer Market Thinking",
  description: "A calm trading research workspace with AI assistance, risk tools, and market intelligence.",
  icons: { icon: '/favicon.svg' },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { var t = localStorage.getItem('twai-color-theme') === 'dark' ? 'dark' : 'light'; document.documentElement.dataset.theme = t; document.documentElement.style.colorScheme = t; } catch (e) { document.documentElement.dataset.theme = 'light'; }` }} />
      </head>
      <body><ThemeProvider><PublicSiteNavbar />{children}</ThemeProvider></body>
    </html>
  );
}

