import "@/lib/i18n";
import { analyse, type AnalysisResult } from "@plasmolens/api-client";
import { STEP_KEYS, type HistoryEntry } from "@plasmolens/domain";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { Competition, Replay } from "@/components/Replay";
import { history, type HistoryRow } from "@/lib/history";
import { chapterAt, complete, prepareDemos, recordings } from "@/lib/replay";
import fixture from "../../web/src/test/fixtures/analysis.json";

jest.mock("expo-file-system", () => ({
  File: class {},
  Directory: class {},
  Paths: { document: {}, cache: {} },
}));
jest.mock("expo-updates", () => ({ reloadAsync: jest.fn() }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("@plasmolens/api-client", () => ({ analyse: jest.fn(), setApiBaseUrl: jest.fn() }));
jest.mock("@/lib/demo", () => ({
  loadDemoManifest: async () => [
    { file: "one.png", label: "Parasitized" },
    { file: "two.png", label: "Uninfected" },
  ],
  demoFile: async (demo: { file: string }) => "file:///" + demo.file,
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ isError: true }),
  useMutation: () => ({}),
}));
jest.mock("@/lib/history", () => ({
  history: { get: jest.fn(), list: jest.fn(), add: jest.fn() },
  newId: () => "other",
  useHistory: () => mockRows,
}));

const entry: HistoryEntry = {
  id: "demo",
  createdAt: "2026-12-13T00:00:00Z",
  filename: "cell.png",
  image: "file:///cell.png",
  truth: "Parasitized",
  result: fixture as unknown as AnalysisResult,
};
const mockRows = [
  { id: "personal" },
  { id: "demo", truth: "Parasitized" },
  { id: "other", truth: "Uninfected" },
] as HistoryRow[];

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  (history.get as jest.Mock).mockImplementation((id: string) =>
    id === "demo" ? entry : { ...entry, id, truth: "Uninfected" },
  );
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const press = (label: string) => fireEvent.press(screen.getByLabelText(label));
const tick = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

test("all eight source frames precede the forest and decision, even on the last tick", () => {
  expect(complete(entry)).toBe(true);
  expect(complete({ ...entry, result: { ...entry.result, steps: null } })).toBe(false);
  expect(STEP_KEYS.map((_, i) => chapterAt(i * 2000))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(chapterAt(20000)).toBe(9);
});

test("play, pause, step, speed and replay operate on the real analysis", async () => {
  await render(<Replay entry={entry} />);
  await press("Play");
  await tick(2000);
  expect(screen.getByText("Enhanced")).toBeTruthy();
  await press("Pause");
  await tick(2000);
  expect(screen.getByText("Enhanced")).toBeTruthy();
  await press("Previous step");
  expect(screen.getByText("Original")).toBeTruthy();
  await press("Next step");
  await press("Playback speed");
  await fireEvent.press(screen.getByRole("radio",{name:/1.5×/}));
  await press("Play");
  await tick(12000);
  expect(screen.getByText("Parasitized")).toBeTruthy();
  await press("Replay");
  expect(screen.getByText("Original")).toBeTruthy();
});

test("scrub pauses and loads the API image matching the chapter", async () => {
  await render(<Replay entry={entry} />);
  const seek = screen.getByLabelText("Playback position");
  await fireEvent(seek, "layout", { nativeEvent: { layout: { width: 200 } } });
  await fireEvent(seek, "responderGrant", { nativeEvent: { locationX: 100 } });
  expect(screen.getByLabelText("Opened mask").props.source.uri).toEqual(
    "data:image/png;base64," + entry.result.steps?.[5].png_base64,
  );
  expect(screen.getByLabelText("Play")).toBeTruthy();
});

test("automatic shows loop and respect Reduce Motion", async () => {
  const view = await render(<Replay entry={entry} present />);
  await tick(22000);
  expect(screen.getByText("Enhanced")).toBeTruthy();
  await view.unmount();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await render(<Replay entry={entry} present />);
  await tick(4000);
  expect(screen.getByText("Original")).toBeTruthy();
  expect(screen.getByLabelText("Play")).toBeTruthy();
});

test("offline competition excludes private uploads and can switch saved demos", async () => {
  expect(recordings(mockRows)).toHaveLength(2);
  expect(history.get).not.toHaveBeenCalledWith("personal");
  await render(<Competition />);
  expect(screen.getByText("Analysis service unavailable")).toBeTruthy();
  await fireEvent.press(screen.getAllByText("Present")[0]);
  expect(screen.getByText(/Case 1/)).toBeTruthy();
  await fireEvent.press(screen.getByText("Next case"));
  expect(screen.getByText(/Case 2/)).toBeTruthy();
  await fireEvent.press(screen.getByText("End show"));
  expect(screen.queryByText(/Case 2/)).toBeNull();
});

test("preparation only requests missing training examples and saves the full API response", async () => {
  jest.mocked(history.list).mockReturnValue(mockRows.slice(0, 2));
  jest.mocked(analyse).mockResolvedValue(entry.result);
  await prepareDemos();
  expect(analyse).toHaveBeenCalledTimes(1);
  expect(history.add).toHaveBeenCalledWith(
    expect.objectContaining({
      truth: "Uninfected",
      sourceUri: "file:///two.png",
      result: entry.result,
    }),
  );
});
