/**
 * Guided tips (coach marks): which screens' tips were seen and whether tips are off, stored in a
 * small JSON file on this phone. Apple HIG › Onboarding: optional, not shown again once skipped,
 * easy to find again (Settings › Show tips again).
 */
import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";

export interface TipsState { off: boolean; seen: string[] }
const EMPTY: TipsState = { off: false, seen: [] };
const file = new File(Paths.document, "tips.json");
const listeners = new Set<() => void>();

function read(): TipsState {
  try {
    if (!file.exists) return EMPTY;
    const v = JSON.parse(file.textSync()) as Partial<TipsState> | null;
    if (!v || typeof v !== "object") return EMPTY;
    return { off: v.off === true, seen: Array.isArray(v.seen) ? v.seen.filter((s) => typeof s === "string") : [] };
  } catch {
    return EMPTY;
  }
}

let current: TipsState = read();

function write(next: TipsState) {
  current = next;
  try {
    if (!file.exists) file.create();
    file.write(JSON.stringify(next));
  } catch {
    /* keep it for this session only */
  }
  listeners.forEach((fn) => fn());
}

export const tips = {
  get: () => current,
  shouldShow: (tour: string, s: TipsState = current) => !s.off && !s.seen.includes(tour),
  markSeen: (tour: string) => { if (!current.seen.includes(tour)) write({ ...current, seen: [...current.seen, tour] }); },
  turnOff: () => write({ ...current, off: true }),
  reset: () => write(EMPTY),
};

export function useTips(): TipsState {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => current);
}
