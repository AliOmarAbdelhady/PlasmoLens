import "@/lib/i18n";
import { inspectCellApiV1InspectionsPost, type AnalysisResult, type Inspection } from "@plasmolens/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Inspect } from "@/components/Inspect";
import fixture from "../../web/src/test/fixtures/analysis.json";

jest.mock("@plasmolens/api-client", () => ({
  ...jest.requireActual("@plasmolens/api-client"),
  inspectCellApiV1InspectionsPost: jest.fn(),
}));
jest.mock("expo-file-system", () => ({
  File: class { exists = false; textSync() { return ""; } write() {} },
  Directory: class {},
  Paths: { document: {}, cache: {} },
}));
jest.mock("expo-updates", () => ({ reloadAsync: jest.fn() }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));

const result = fixture as unknown as AnalysisResult;
const entry = { id: "1", createdAt: "2026-12-13T00:00:00Z", filename: "cell.png", image: "file:///cell.png", result };
const api = inspectCellApiV1InspectionsPost as jest.Mock;
async function show(tool: "trees" | "evidence" | "audit" | "stress", partial: Partial<Inspection>) {
  api.mockResolvedValue({ status: 200, data: {
    model_sha256: result.model_sha256, pipeline_hash: result.pipeline_hash,
    probability: result.probability_parasitized, simulations: [], ...partial,
  } });
  await render(<QueryClientProvider client={new QueryClient()}>
    <Inspect tool={tool} entry={entry} />
  </QueryClientProvider>);
}

test("a new model cannot silently explain a different prediction", async () => {
  await show("trees", { model_sha256: "different" });
  expect(await screen.findByText(/This result has changed/)).toBeTruthy();
});

test("tapping another tree changes the decision path", async () => {
  await show("trees", { trees: ["spot_area_ratio", "n_spots"].map(feature => ({
    leaf_samples: 12, probability: 0.8, path: [{ feature, value: 1, threshold: 0.5, left: false }],
  })) });
  expect(await screen.findByText("spot_area_ratio")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: /Tree 2/ }));
  expect(screen.getByText("n_spots")).toBeTruthy();
});

test("no spots is a supported state", async () => {
  await show("evidence", { spots: [] });
  expect(await screen.findByText(/No purple spots/)).toBeTruthy();
});

test("stress strength triggers a fresh request", async () => {
  await show("stress", {});
  await fireEvent.press(await screen.findByText("Strong"));
  await screen.findByText("Strong");
  expect(api).toHaveBeenLastCalledWith(expect.anything(), { tool: "stress", level: 3 }, expect.anything());
});

test("audit discloses unavailable second model", async () => {
  await show("audit", { audit: { second_opinion: null, review: true, distance: 15, outliers: 1, limit: 10 } });
  expect(await screen.findByText("Second model unavailable")).toBeTruthy();
  expect(screen.getByText("Review recommended")).toBeTruthy();
});

test("long tree paths show four branches at a time", async () => {
  const path = Array.from({ length: 5 }, (_, i) => ({ feature: "feature_" + i, left: true, value: 1, threshold: 2 }));
  await show("trees", { trees: [{ path, probability: 0.4, leaf_samples: 4 }] });
  await screen.findByText("feature_3");
  expect(screen.queryByText("feature_4")).toBeNull();
  await fireEvent.press(screen.getByText("Next step"));
  expect(screen.getByText("feature_4")).toBeTruthy();
  expect(screen.queryByText("feature_0")).toBeNull();
});

test("effect picker shows one comparison and switches its warnings", async () => {
  const simulations = ["blur", "bright", "dim", "noise"].map((kind, i) => ({
    kind, preview: "png", probability: 0.15 * i, spots: i, warnings: i ? [] : ["blurry"], changed: false,
  }));
  await show("stress", { simulations });
  await screen.findByText(/blurrier/);
  expect(screen.getAllByText("Simulated")).toHaveLength(1);
  await fireEvent.press(screen.getByText(/Noise σ/));
  expect(screen.queryByText(/blurrier/)).toBeNull();
  expect(screen.getByText("3 spots")).toBeTruthy();
});
