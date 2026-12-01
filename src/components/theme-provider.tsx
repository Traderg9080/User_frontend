"use client";

import { createContext, useCallback, useContext, useEffect, type ReactNode } from "react";

export type ColorTheme = "dark" | "light";
const STORAGE_KEY = "twai-color-theme";
const ThemeContext = createContext<{ theme: ColorTheme; toggleTheme: () => void } | null>(null);

function applyDarkTheme() {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = "dark";
  document.documentElement.style.colorScheme = "dark";
  try { localStorage.setItem(STORAGE_KEY, "dark"); } catch { /* Browser storage is optional. */ }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    applyDarkTheme();
    const enforceDark = () => applyDarkTheme();
    window.addEventListener("focus", enforceDark);
    return () => window.removeEventListener("focus", enforceDark);
  }, []);

  // Retain the old context contract for compatibility; switching is intentionally disabled.
  const toggleTheme = useCallback(() => applyDarkTheme(), []);

  return <ThemeContext.Provider value={{ theme: "dark", toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useColorTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useColorTheme must be used inside ThemeProvider");
  return context;
}