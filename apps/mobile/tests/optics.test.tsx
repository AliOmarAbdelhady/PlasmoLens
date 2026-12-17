import "@/lib/i18n";
import { exploreOptics, type AnalysisResult } from "@plasmolens/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Optics } from "@/components/Optics";
import fixture from "../../web/src/test/fixtures/analysis.json";

jest.mock("@plasmolens/api-client", () => ({
  ...jest.requireActual("@plasmolens/api-client"),
  exploreOptics: jest.fn(),
}));
jest.mock("expo-file-system", () => ({
  File: class {
    exists = false;
    textSync() {
      return "";
    }
    write() {}
  },
  Directory: class {},
  Paths: { document: {}, cache: {} },
}));
jest.mock("expo-updates", () => ({ reloadAsync: jest.fn() }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));

const result = fixture as unknown as AnalysisResult;
const entry = {
  id: "1",
  createdAt: "2026-12-13T00:00:00Z",
  filename: "cell.png",
  image: "file:///cell.png",
  result,
};
const api = exploreOptics as jest.Mock;
async function show(tool: "heatmap" | "microscope", model = result.model_sha256) {
  api.mockResolvedValue({
    status: 200,
    data: {
      model_sha256: model,
      pipeline_hash: result.pipeline_hash,
      probability: result.probability_parasitized,
      width: 120,
      height: 120,
      preview: "png",
      deltas: [-0.05, 0.1, ...Array(14).fill(0)],
    },
  });
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <Optics tool={tool} entry={entry} />
    </QueryClientProvider>,
  );
}

test("strongest tile is selected and other signed scores can be inspected", async () => {
  await show("heatmap");
  await screen.findByText(/Row 1, column 2 · \+10 percentage points/);
  await fireEvent.press(screen.getByRole("button", { name: /Row 1, column 1/ }));
  expect(screen.getByText(/Row 1, column 1 · -5 percentage points/)).toBeTruthy();
  await fireEvent.press(screen.getByText("Mean cell colour"));
  expect(api).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ reference: "mean" }),
    expect.anything(),
  );
});
test("lens changes locally and channel changes request the server preview", async () => {
  await show("microscope");
  await screen.findByLabelText("Move the view");
  await fireEvent.press(screen.getByText("Lens"));
  expect(screen.getByText("16×")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Viewing layer"));
  await fireEvent.press(screen.getByText("Red"));
  expect(api).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ layer: "red" }),
    expect.anything(),
  );
});
test("mismatched model blocks comparison", async () => {
  await show("heatmap", "other");
  expect(await screen.findByText(/This result has changed/)).toBeTruthy();
  expect(screen.queryByText(/percentage points/)).toBeNull();
});

test("the illumination and defocus menus keep numeric values when switching controls", async () => {
  await show("microscope");
  await screen.findByLabelText("Move the view");
  await fireEvent.press(screen.getByLabelText("Illumination"));
  await fireEvent.press(screen.getByRole("radio", { name: "80%" }));
  await fireEvent.press(screen.getByLabelText("Defocus"));
  await fireEvent.press(screen.getByRole("radio", { name: "2" }));
  expect(api).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ light: -1, defocus: 2 }),
    expect.anything(),
  );
});
