import { render, screen, fireEvent } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import i18n from "@/i18n";
import fixture from "@/test/fixtures/analysis.json";
import type { AnalysisResult } from "@plasmolens/api-client";
import Inspect from "../Inspect";

const api = vi.hoisted(() => vi.fn());
vi.mock("@plasmolens/api-client", async (original) => ({
  ...(await original<typeof import("@plasmolens/api-client")>()),
  exploreOptics: api,
  comparisonApiV1ComparisonPost: api,
  inspectCellApiV1InspectionsPost: api,
}));
vi.mock("@/lib/history", () => ({ dataUrlToBlob: async () => new Blob() }));

const result = fixture as unknown as AnalysisResult;
const entry = { id: "1", filename: "cell.png", image: "data:,", createdAt: "", result };
const base = {
  model_sha256: result.model_sha256,
  pipeline_hash: result.pipeline_hash,
  probability: result.probability_parasitized,
};
const details = { trees: [], spots: [], simulations: [], audit: null, ...base };
async function show(tool: string, data: object) {
  await i18n.changeLanguage("en");
  api.mockResolvedValue({ status: 200, data });
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <Inspect tool={tool} entry={entry} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

test("heatmap selects peak then shows signed difference for tapped tile", async () => {
  await show("heatmap", { ...base, width: 120, height: 120, deltas: [0.2, -0.1, ...Array(14).fill(0)] });
  expect(await screen.findByText(/Row 1, column 1 · \+20/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Row 1, column 2/ }));
  expect(screen.getByText(/Row 1, column 2 · -10/)).toBeInTheDocument();
});

test("microscope lens doubles magnification", async () => {
  await show("microscope", { ...base, preview: "png", deltas: [] });
  fireEvent.click(await screen.findByText("Lens"));
  expect(screen.getByText("16×")).toBeInTheDocument();
});

test("inspection with a stale hash blocks display", async () => {
  await show("trees", { ...details, model_sha256: "stale" });
  expect(await screen.findByText(/This result has changed/)).toBeInTheDocument();
});

test.each([
  ["trees", { ...details, trees: [{ probability: 0.6, path: [], leaf_samples: 32 }] }, /Leaf reached/],
  ["evidence", details, /No purple spots/],
  [
    "stress",
    {
      ...details,
      simulations: [
        { kind: "blur", probability: 0.8, changed: true, spots: 1, warnings: [], preview: "png" },
      ],
    },
    /Decision changed/,
  ],
  [
    "audit",
    { ...details, audit: { review: true, distance: 4, limit: 1, outliers: 1, second_opinion: null } },
    /Review recommended/,
  ],
  ["opinion", { ...result, svm_probability: 0.75 }, /Both models agree/],
  [
    "compare",
    {
      ...result,
      match: {
        label: "Uninfected",
        proximity: 0.3,
        measurements: { n_spots: 1 },
        differences: { n_spots: -1 },
      },
    },
    /Closest opposite label/,
  ],
] as const)("%s renders the appropriate analysis", async (tool, data, expected) => {
  await show(tool, data);
  expect(await screen.findByText(expected)).toBeInTheDocument();
});
