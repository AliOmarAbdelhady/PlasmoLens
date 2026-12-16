import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

export type ThemeChoice = "system" | "light" | "dark";
const KEY = "plasmolens.theme";
const listeners = new Set<() => void>();
const scheme = typeof window === "undefined" ? undefined : window.matchMedia?.("(prefers-color-scheme: dark)");

function read(): ThemeChoice {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}
let current: ThemeChoice = typeof window === "undefined" ? "system" : read();
let saved = true;

function apply(t: ThemeChoice) {
  current = t;
  const root = document.documentElement;
  if (t === "system") delete root.dataset.theme;
  else root.dataset.theme = t;
  try {
    if (t === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
    saved = true;
  } catch {
    saved = false;
  }
  listeners.forEach((fn) => fn());
}

const dark = (choice: ThemeChoice) => choice === "system" ? !!scheme?.matches : choice === "dark";

// https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition — circular reveal.
// https://developer.chrome.com/docs/web-platform/view-transitions/same-document — sync React updates.
let active: ViewTransition | undefined;
function setTheme(next: ThemeChoice, control: HTMLElement) {
  active?.skipTransition();
  active = undefined;
  if (!document.startViewTransition || !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches
    || dark(current) === dark(next)) {
    apply(next);
    return;
  }

  const box = control.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement;
  root.style.setProperty("--theme-center", `${x}px ${y}px`);
  root.style.setProperty("--theme-radius", `${Math.ceil(radius)}px`);
  root.dataset.reveal = "theme";
  function clean() {
    delete root.dataset.reveal;
    root.style.removeProperty("--theme-center");
    root.style.removeProperty("--theme-radius");
  }
  try {
    const transition = document.startViewTransition(() => {
      if (transition === active) flushSync(() => apply(next));
    });
    active = transition;
    // Skipping a transition rejects ready, but still runs the update callback.
    void transition.ready.catch(() => {});
    const finish = () => {
      if (active && active !== transition) return;
      active = undefined;
      clean();
    };
    void transition.finished.then(finish, finish);
  } catch {
    clean();
    apply(next);
  }
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  scheme?.addEventListener?.("change", fn);
  return () => {
    listeners.delete(fn);
    scheme?.removeEventListener?.("change", fn);
  };
}

/** Both navigation bars and Studio share appearance, device changes and storage failures. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current, () => "system" as ThemeChoice);
  const isDark = useSyncExternalStore(subscribe, () => dark(current), () => false);
  const persisted = useSyncExternalStore(subscribe, () => saved, () => true);
  return { theme, isDark, persisted, setTheme };
}
