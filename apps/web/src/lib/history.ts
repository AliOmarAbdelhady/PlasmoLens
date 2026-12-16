/**
 * On-device history (DECISIONS 2026-12-11: nothing is stored on the server).
 * Entries live in localStorage; the oldest are dropped when storage runs out.
 */
import type { HistoryEntry } from "@plasmolens/domain";

export type { HistoryEntry };

const KEY = "plasmolens.history.v1";
const MAX = 25;
const listeners = new Set<() => void>();
let cache: HistoryEntry[] | null = null;

function read(): HistoryEntry[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(entries: HistoryEntry[]): void {
  let list = entries.slice(0, MAX);
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      break;
    } catch {
      if (list.length <= 1) break; // keep it in memory only
      list = list.slice(0, -1);
    }
  }
  cache = list;
  listeners.forEach((fn) => fn());
}

export const history = {
  list: read,
  get: (id: string) => read().find((e) => e.id === id),
  add(entry: HistoryEntry) {
    write([entry, ...read().filter((e) => e.id !== entry.id)]);
  },
  remove(id: string) {
    write(read().filter((e) => e.id !== id));
  },
  clear() {
    write([]);
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        cache = null;
        fn();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(fn);
      window.removeEventListener("storage", onStorage);
    };
  },
};

export function newId(): string {
  return crypto.randomUUID();
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}
