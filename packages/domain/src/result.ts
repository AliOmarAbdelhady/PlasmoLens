/** Result helpers shared by web and mobile. Pure functions: no DOM, no React Native. */
import type { AnalysisResult } from "@plasmolens/api-client";
import { pct } from "./format";

/** Half-width of the borderline band around the cut-off (ml/src/plasmolens/explain.py). */
export const BORDERLINE = 0.15;

/** The 8 intermediate images in pipeline order (RULES §5). */
export const STEP_KEYS = [
  "original", "enhanced", "cell_mask", "eroded_mask", "purple_mask", "opened_mask", "edges", "components",
] as const;
export type StepKey = (typeof STEP_KEYS)[number];

export type Label = "Parasitized" | "Uninfected";

/** One saved result. History is on-device only (DECISIONS 2026-12-11). */
export interface HistoryEntry {
  id: string;
  createdAt: string;
  filename: string;
  /** Web: the uploaded file as a data URL. Mobile: a file:// URI in the app's document folder. */
  image: string;
  /** Dataset folder label for demo (training) cells; absent for the visitor's own images. */
  truth?: Label;
  result: AnalysisResult;
}

/** Demo gallery item (training split only — ml/scripts/build_demo.py). */
export interface DemoItem {
  file: string;
  label: Label;
  patient_id: string;
}

/** The 7 failure types of the test-set failure analysis (plasmolens.explain), as stable codes. */
export const FAILURE_TYPES = [
  "no_spot", "faint_spot", "outweighed", "false_object", "false_edge", "colour_texture", "segmentation",
] as const;
export type FailureType = (typeof FAILURE_TYPES)[number];

/**
 * One misclassified TEST cell in the failure gallery (ml/scripts/build_failures.py). Every value
 * comes from the saved one-time test evaluation; the apps never run the model on these cells (R7).
 */
export interface FailureItem {
  file: string;
  patient_id: string;
  truth: Label;
  predicted: Label;
  probability_parasitized: number;
  type: FailureType;
  /** English category and reason, as written by the failure analysis. */
  category: string;
  reason: string;
  label_recheck: boolean;
  misleading: { feature: string; value: number; median_true: number; median_pred: number }[];
  /** The 8 pipeline images; `file` is relative to the gallery folder. */
  steps: { key: StepKey; title: string; file: string }[];
}

export interface FailureManifest {
  split: "test";
  n_misclassified: number;
  n_test: number;
  items: FailureItem[];
}

/** Model confidence in its (wrong) answer. */
export const failureConfidence = (it: FailureItem): number =>
  it.predicted === "Parasitized" ? it.probability_parasitized : 1 - it.probability_parasitized;

/** Gallery items in a fixed order: by failure type, then file name. */
export function sortFailures(items: FailureItem[]): FailureItem[] {
  const rank = (t: FailureType) => FAILURE_TYPES.indexOf(t);
  return [...items].sort((a, b) => rank(a.type) - rank(b.type) || a.file.localeCompare(b.file));
}

/**
 * The plain-language reason as an i18n key + options, from the API's stable code + params.
 * Callers pass it to their own `t()` (i18next on both apps).
 */
export function reasonKey(
  reason: { code: string; text: string; params?: Record<string, unknown> | null },
  lang: string,
): [string, { defaultValue: string; count: number; ratio: string }] {
  const p = reason.params ?? {};
  const ratio = typeof p.spot_area_ratio === "number" ? pct(p.spot_area_ratio, lang, 1) : "";
  return [`reason.${reason.code}`, { defaultValue: reason.text, count: Number(p.n_spots ?? 0), ratio }];
}

/** Feature meaning for display; falls back to the column name. */
export const meaningOf = (ev: { feature: string; meaning: string }): string => ev.meaning || ev.feature;

/** Where a value sits between typical Uninfected (0) and typical Parasitized (1). */
export function trackPosition(position: number, decision: string): number {
  return Math.min(1, Math.max(0, decision === "Parasitized" ? position : 1 - position));
}

/** JSON export without the heavy images (steps, overlay, thumbnails). */
export function resultForExport(entry: HistoryEntry): Record<string, unknown> {
  const { steps: _s, overlay_png_base64: _o, ...rest } = entry.result;
  void _s; void _o;
  const similar = rest.similar && {
    ...rest.similar,
    items: rest.similar.items.map((c) => ({ ...c, thumbnail_jpeg_base64: null })),
  };
  return { filename: entry.filename, ...rest, similar };
}
