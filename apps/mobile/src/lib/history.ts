/**
 * On-device history (DECISIONS 2026-12-11: nothing is stored on the server). Each result is a JSON
 * file next to a copy of the uploaded image in the app's document folder; a small index keeps the
 * list fast. The newest 25 are kept, as on the web.
 */
import type { HistoryEntry, Label } from "@plasmolens/domain";
import { Directory, File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";

export type { HistoryEntry };
export interface HistoryRow {
  id: string;
  createdAt: string;
  filename: string;
  image: string;
  truth?: Label;
  decision: string;
  probability: number;
  flagged: boolean;
}

const MAX = 25;
const dir = new Directory(Paths.document, "history");
const indexFile = new File(Paths.document, "history-index.json");
const listeners = new Set<() => void>();
let rows: HistoryRow[] | null = null;

function ensureDir() {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
}

/**
 * Images are saved by file name only. iOS moves the app's container (new UUID in the path) on
 * updates and reinstalls, so an absolute file:// URI saved earlier would stop working. Older
 * entries that still hold an absolute URI are resolved by their last path segment.
 */
const baseName = (image: string) => image.split("/").pop() ?? image;
const resolveImage = (image: string) => new File(dir, baseName(image)).uri;

function readIndex(): HistoryRow[] {
  if (rows) return rows;
  try {
    const parsed: unknown = indexFile.exists ? JSON.parse(indexFile.textSync()) : [];
    rows = Array.isArray(parsed)
      ? (parsed as HistoryRow[]).filter((r) => r && typeof r.id === "string" && typeof r.image === "string")
        .map((r) => ({ ...r, image: resolveImage(r.image) }))
      : [];
  } catch {
    rows = [];
  }
  return rows;
}

function writeIndex(next: HistoryRow[]) {
  rows = next;
  try {
    indexFile.writeSync(JSON.stringify(next.map((r) => ({ ...r, image: baseName(r.image) }))));
  } catch { /* keep in memory */ }
  listeners.forEach((fn) => fn());
}

function removeFiles(row: HistoryRow) {
  for (const f of [new File(dir, `${row.id}.json`), new File(dir, baseName(row.image))]) {
    try { if (f.exists) f.delete(); } catch { /* ignore */ }
  }
}

export const history = {
  list: readIndex,
  get(id: string): HistoryEntry | undefined {
    const row = readIndex().find((r) => r.id === id);
    if (!row) return undefined;
    try {
      const entry = JSON.parse(new File(dir, `${id}.json`).textSync()) as HistoryEntry;
      return { ...entry, image: resolveImage(entry.image) };
    } catch {
      return undefined;
    }
  },
  /** Copy the picked image into the app's folder and save the result. */
  async add(entry: Omit<HistoryEntry, "image"> & { sourceUri: string }): Promise<void> {
    ensureDir();
    const ext = entry.filename.match(/\.(png|jpe?g|webp)$/i)?.[1]?.toLowerCase() ?? "jpg";
    const image = new File(dir, `${entry.id}.${ext}`);
    await new File(entry.sourceUri).copy(image);
    const { sourceUri: _s, ...rest } = entry;
    void _s;
    const saved: HistoryEntry = { ...rest, image: image.name };
    await new File(dir, `${entry.id}.json`).write(JSON.stringify(saved));
    const r = entry.result;
    const row: HistoryRow = {
      id: entry.id, createdAt: entry.createdAt, filename: entry.filename, image: image.uri, truth: entry.truth,
      decision: r.decision, probability: r.probability_parasitized, flagged: r.borderline || !r.reliable,
    };
    const all = [row, ...readIndex().filter((x) => x.id !== row.id)];
    all.slice(MAX).forEach(removeFiles);
    writeIndex(all.slice(0, MAX));
  },
  remove(id: string) {
    const row = readIndex().find((r) => r.id === id);
    if (row) removeFiles(row);
    writeIndex(readIndex().filter((r) => r.id !== id));
  },
  clear() {
    readIndex().forEach(removeFiles);
    writeIndex([]);
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useHistory(): HistoryRow[] {
  return useSyncExternalStore(history.subscribe, history.list, history.list);
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
