/**
 * Guided tips (coach marks): which screens' tips were seen, and whether tips are turned off.
 * Per-browser convenience in localStorage; every read and write is guarded (private mode etc.).
 * Apple HIG › Onboarding: optional, not shown again once skipped, easy to find again later.
 */
import { useSyncExternalStore } from "react";

export interface TipsState { off: boolean; seen: string[] }
const KEY = "plasmolens.tips";
const EMPTY: TipsState = { off: false, seen: [] };
const listeners = new Set<() => void>();

function read(): TipsState {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<TipsState> | null;
    if (!v || typeof v !== "object") return EMPTY;
    return { off: v.off === true, seen: Array.isArray(v.seen) ? v.seen.filter((s) => typeof s === "string") : [] };
  } catch {
    return EMPTY;
  }
}

let current: TipsState = typeof window === "undefined" ? EMPTY : read();

function write(next: TipsState) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* keep it for this visit only */
  }
  listeners.forEach((fn) => fn());
}

export const tips = {
  get: () => current,
  shouldShow: (tour: string, s: TipsState = current) => !s.off && !s.seen.includes(tour),
  markSeen: (tour: string) => { if (!current.seen.includes(tour)) write({ ...current, seen: [...current.seen, tour] }); },
  turnOff: () => write({ ...current, off: true }),
  reset: () => write(EMPTY),
  /** Test helper: re-read storage. */
  reload: () => { current = read(); listeners.forEach((fn) => fn()); },
};

export function useTips(): TipsState {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => current,
    () => EMPTY,
  );
}
