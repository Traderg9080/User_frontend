"use client";

import { Moon, Sun } from "lucide-react";
import { useColorTheme } from "@/components/theme-provider";

/** Shared accessible theme switch for public navigation and dashboard toolbar. */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useColorTheme();
  const goingLight = theme === "dark";
  return (
    <button
      type="button"
      className={`twai-theme-toggle${compact ? " twai-theme-toggle--compact" : ""}`}
      onClick={toggleTheme}
      aria-label={`Switch to ${goingLight ? "light" : "dark"} mode`}
      title={`Switch to ${goingLight ? "light" : "dark"} mode`}
    >
      {goingLight ? <Sun size={17} strokeWidth={1.8} aria-hidden="true" /> : <Moon size={17} strokeWidth={1.8} aria-hidden="true" />}
      <span className="twai-theme-label">{goingLight ? "Light mode" : "Dark mode"}</span>
    </button>
  );
}
