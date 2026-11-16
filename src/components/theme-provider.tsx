"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type ColorTheme = "dark" | "light";
const STORAGE_KEY = "twai-color-theme";
const ThemeContext = createContext<{ theme: ColorTheme; toggleTheme: () => void } | null>(null);

function getStoredTheme(): ColorTheme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "dark" ? "dark" : "light";
  } catch {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }
}

function applyTheme(theme: ColorTheme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* Browsers may block storage. */ }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Matches the server markup; the pre-paint script applies any saved theme.
  const [theme, setTheme] = useState<ColorTheme>("light");

  useEffect(() => {
    const selected = getStoredTheme();
    setTheme(selected);
    applyTheme(selected);
    const synchronizeAcrossTabs = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        const next = event.newValue === "dark" ? "dark" : "light";
        document.documentElement.dataset.theme = next;
        document.documentElement.style.colorScheme = next;
        setTheme(next);
      }
    };
    window.addEventListener("storage", synchronizeAcrossTabs);
    return () => window.removeEventListener("storage", synchronizeAcrossTabs);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useColorTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useColorTheme must be used inside ThemeProvider");
  return context;
}
