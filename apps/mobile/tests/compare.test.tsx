import "@/lib/i18n";
import type { Comparison } from "@plasmolens/api-client";
import type { HistoryEntry } from "@plasmolens/domain";
import { render, screen } from "@testing-library/react-native";
import { Compare } from "@/components/Compare";

jest.mock("expo-file-system", () => ({ File: class {}, Paths: { document: {} } }));
jest.mock("expo-updates", () => ({ reloadAsync: jest.fn() }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: mockComparison }) }));

const entry = { id: "demo", image: "file:///cell.png" } as HistoryEntry;
const mockComparison: Comparison = {
  decision: "Uninfected", probability_parasitized: 0.18, reliable: true, svm_probability: 0.8,
  match: {
    label: "Parasitized", proximity: 0.36, thumbnail_jpeg_base64: "aa",
    measurements: { n_spots: 3, spot_area_ratio: 0.07 }, differences: { n_spots: 1, spot_area_ratio: 0.025 },
  },
};

test("disagreement preserves the official decision and shows both scores", async () => {
  await render(<Compare tool="opinion" entry={entry} />);
  expect(screen.getByText(/Models disagree/)).toBeTruthy();
  expect(screen.getByText(/Random Forest · official result/)).toBeTruthy();
  expect(screen.getByText(/18.0%/)).toBeTruthy();
  expect(screen.getByText(/80.0%/)).toBeTruthy();
});

test("training example minus selected cell uses percentage points", async () => {
  await render(<Compare tool="compare" entry={entry} />);
  expect(screen.getByText(/36.0%/)).toBeTruthy();
  expect(screen.getByText("4.50%")).toBeTruthy();
  expect(screen.getByText("7.00%")).toBeTruthy();
  expect(screen.getByText(/\+2.50/)).toBeTruthy();
});
