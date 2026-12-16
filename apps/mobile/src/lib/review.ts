import type { BatchResult } from "@plasmolens/api-client";
import type { HistoryEntry } from "@plasmolens/domain";

type Item = BatchResult["items"][number];
export const needsReview = (item: Item) => !item.result || !item.result.reliable || item.result.borderline;
function priority({ result: r }: Item) {
  return !r ? -1 : (!r.reliable ? 0 : r.borderline ? 1 : 2) + Math.abs(r.probability_parasitized - r.threshold);
}
export function ranked(items: Item[]) {
  return [...items].sort((a, b) => priority(a) - priority(b) || a.index - b.index);
}
export type Annotation = { note?: string; done?: boolean };
export interface Review {
  batch: BatchResult;
  photos: string[];
  annotations: Record<number, Annotation>;
}
// Session only. Replacing the batch drops references to the previous photos and notes.
let latest: Review | undefined;
export function startReview(batch: BatchResult, photos: string[]) {
  latest = { batch, photos, annotations: {} };
}
export function currentReview() {
  return latest;
}

type Prediction = HistoryEntry["result"];
export function matches(first: Prediction, next: Prediction) {
  const keys = Object.keys(first.features);
  return (
    first.model_sha256 === next.model_sha256 &&
    first.pipeline_hash === next.pipeline_hash &&
    first.threshold === next.threshold &&
    first.decision === next.decision &&
    Math.abs(first.probability_parasitized - next.probability_parasitized) < 1e-12 &&
    keys.length === Object.keys(next.features).length &&
    keys.every((k) => first.features[k] === next.features[k])
  );
}
export function passport({ id, createdAt, filename, result: r }: HistoryEntry) {
  return {
    id,
    createdAt,
    filename,
    model_sha256: r.model_sha256,
    pipeline_hash: r.pipeline_hash,
    threshold: r.threshold,
    decision: r.decision,
    probability_parasitized: r.probability_parasitized,
    features: r.features,
    quality: r.quality,
  };
}

export function annotate(index: number, value: Annotation) {
  if (!latest) return {};
  const previous = latest.annotations;
  latest.annotations = { ...previous, [index]: { ...previous[index], ...value } };
  return latest.annotations;
}
