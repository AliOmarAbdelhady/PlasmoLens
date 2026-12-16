import type { BatchResult, AnalysisResult } from "@plasmolens/api-client";
import fixture from "../../web/src/test/fixtures/analysis.json";
import { startReview, currentReview, annotate, matches, ranked, needsReview, passport } from "@/lib/review";

const result = fixture as unknown as AnalysisResult;
const items = [0.91, 0.49, 0.88, 0.51].map((p, index) => ({
  index,
  ok: true,
  filename: String(index),
  error: null,
  result: {
    ...result,
    probability_parasitized: p,
    threshold: 0.5,
    reliable: index !== 2,
    borderline: index === 1 || index === 3,
  },
}));
test("review prioritises errors then quality and borderline without rearranging batch", () => {
  const rows = [...items, { ...items[0], index: 4, result: null }];
  expect(ranked(rows).map((it) => it.index)).toEqual([4, 2, 1, 3, 0]);
  expect(rows.filter(needsReview)).toHaveLength(4);
  expect(rows[0].index).toBe(0);
});
test("annotations follow item IDs and cannot survive a new batch", () => {
  const batch = { items } as BatchResult;
  startReview(batch, []);
  annotate(1, { note: "example" });
  annotate(1, { done: true });
  expect(currentReview()?.annotations[1]).toEqual({ note: "example", done: true });
  startReview(batch, []);
  expect(currentReview()?.annotations).toEqual({});
});
test("passport contains measurements but no images and detects changes", () => {
  const record = passport({ id: "test", createdAt: "today", filename: "cell.png", image: "local", result });
  expect(record.features).toEqual(result.features);
  expect(record).not.toHaveProperty("steps");
  expect(record).not.toHaveProperty("image");
  expect(matches(result, { ...result })).toBe(true);
  for (const change of [{ model_sha256: "new" }, { pipeline_hash: "new" }, { features: {} }, { threshold: 0.8 }]) {
    expect(matches(result, { ...result, ...change })).toBe(false);
  }
});
