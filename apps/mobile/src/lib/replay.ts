import { analyse } from "@plasmolens/api-client";
import { STEP_KEYS, type HistoryEntry } from "@plasmolens/domain";
import { filePart } from "./api";
import { demoFile, loadDemoManifest } from "./demo";
import { history, newId, type HistoryRow } from "./history";

export const chapters = [...STEP_KEYS, "model", "decision"] as const;
export const duration = 20000;
export const interval = duration / chapters.length;
export const chapterAt = (ms: number) => Math.min(chapters.length - 1, Math.floor(ms / interval));
export const clampTime = (ms: number) => Math.max(0, Math.min(duration, ms));
export const complete = (entry: HistoryEntry) =>
  STEP_KEYS.every((key) => entry.result.steps?.some((s) => s.key === key && s.png_base64));

const labels = ["Parasitized", "Uninfected"] as const;

// Only training examples have truth. Never project a visitor’s personal photos.
export function recordings(rows: HistoryRow[]) {
  const available: HistoryEntry[] = [];
  for (const label of labels) {
    for (const row of rows) {
      if (row.truth !== label) continue;
      const entry = history.get(row.id);
      if (entry?.truth !== label || !complete(entry)) continue;
      available.push(entry);
      break;
    }
  }
  return available;
}

export async function prepareDemos() {
  const manifest = await loadDemoManifest();
  for (const label of labels) {
    if (recordings(history.list()).some((entry) => entry.truth === label)) continue;
    const demo = manifest.find((item) => item.label === label);
    if (!demo) throw new Error("Missing training demo");
    const sourceUri = await demoFile(demo);
    const result = await analyse(filePart(sourceUri, demo.file));
    const id = newId();
    await history.add({
      id,
      sourceUri,
      filename: demo.file,
      createdAt: new Date().toISOString(),
      truth: label,
      result,
    });
    const saved = history.get(id);
    if (!saved || !complete(saved)) throw new Error("Incomplete recording");
  }
}
