import { useSyncExternalStore } from "react";

export type ThemeChoice = "system" | "light" | "dark";
const KEY = "plasmolens.theme";
const listeners = new Set<() => void>();

function read(): ThemeChoice {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}
let current: ThemeChoice = typeof window === "undefined" ? "system" : read();

function set(t: ThemeChoice) {
  current = t;
  const root = document.documentElement;
  if (t === "system") delete root.dataset.theme;
  else root.dataset.theme = t;
  try {
    if (t === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* private mode: keep it for this visit only */
  }
  listeners.forEach((fn) => fn());
}

/** One shared theme for every toggle on the page (top bar and floating bar stay in sync). */
export function useTheme(): [ThemeChoice, (t: ThemeChoice) => void] {
  const theme = useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => current,
    () => "system" as ThemeChoice,
  );
  return [theme, set];
}
