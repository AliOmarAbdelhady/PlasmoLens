/**
 * Public surface of the generated PlasmoLens client. The fetcher throws `ApiProblem` on any
 * non-2xx response, so these helpers return the success body only.
 */
import {
  analyseApiV1AnalysesPost,
  analysisReportApiV1AnalysesReportPost,
  batchesApiV1BatchesPost,
  exportsApiV1ExportsPost,
  healthApiV1HealthGet,
  modelApiV1ModelGet,
  shareCardApiV1AnalysesShareCardPost,
  type AnalysisResult,
  type BatchResult,
  type Health,
  type ModelInfo,
} from "./generated/api";

export * from "./generated/api";
export { ApiProblem, apiFetch, setApiBaseUrl } from "./fetcher";

const ok = async <R extends { status: number; data: unknown }>(p: Promise<R>): Promise<unknown> =>
  (await p).data;

export const analyse = (file: Blob, signal?: AbortSignal): Promise<AnalysisResult> =>
  ok(analyseApiV1AnalysesPost({ file }, { include_images: true }, { signal })) as Promise<AnalysisResult>;

export const analyseBatch = (files: Blob[], signal?: AbortSignal): Promise<BatchResult> =>
  ok(batchesApiV1BatchesPost({ files }, { include_images: false }, { signal })) as Promise<BatchResult>;

export const exportBatch = (files: Blob[], format: "csv" | "json" | "pdf"): Promise<Blob> =>
  ok(exportsApiV1ExportsPost({ files }, { format })).then((d: unknown) =>
    d instanceof Blob ? d : new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));

export const resultReport = (file: Blob): Promise<Blob> =>
  ok(analysisReportApiV1AnalysesReportPost({ file })) as Promise<Blob>;

export const resultShareCard = (file: Blob): Promise<Blob> =>
  ok(shareCardApiV1AnalysesShareCardPost({ file })) as Promise<Blob>;

export const getModelInfo = (): Promise<ModelInfo> => ok(modelApiV1ModelGet()) as Promise<ModelInfo>;
export const getHealth = (): Promise<Health> => ok(healthApiV1HealthGet()) as Promise<Health>;
