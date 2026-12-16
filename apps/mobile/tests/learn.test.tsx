import "@/lib/i18n";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { Live } from "@/components/Live";
import { Learn } from "@/components/Learn";
import { deck, loadProgress, loadTeaching, normalizeCode, practiceOrder, type Cell } from "@/lib/learn";

const mockFiles = new Map<string, string>();
const mockCells: Cell[] = Array.from({ length: 20 }, (_, i) => ({
  file: `cell-${i}.png`, label: "Uninfected", decision: "Parasitized", probability_parasitized: 0.51 + i / 50,
  fold: 1, n_spots: 1, spot_area_ratio: 0.002,
}));

jest.mock("expo-file-system", () => ({
  Paths: { document: "doc" },
  File: class {
    key: string;
    constructor(_: string, name: string) { this.key = name; }
    get exists() { return mockFiles?.has(this.key); }
    create() { mockFiles.set(this.key, ""); }
    textSync() { return mockFiles.get(this.key); }
    writeSync(value: string) { mockFiles.set(this.key, value); }
  },
}));
jest.mock("expo-updates", () => ({ reloadAsync: jest.fn() }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ code: "123456" }) }));
jest.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: mockCells }) }));

test("a shared code produces identical unique cells across devices and distinct successive rounds", () => {
  const code = normalizeCode("١٢٣٤٥٦");
  const rounds = [0,1,2,3].flatMap(i => deck(mockCells, code, i));
  expect(new Set(rounds).size).toBe(20);
  expect(deck([...mockCells].reverse(), "123456", 0)).toEqual(rounds.slice(0,5));
  expect(deck(mockCells, "567890", 0)).not.toEqual(rounds.slice(0,5));
});

const tap = async (name: string) => fireEvent.press(screen.getByRole("button", { name }));

test("manual QR routes to a prefilled round and the live answer locks before reveal, then shows measurements and scores once", async () => {
  await render(<Live />);
  expect(screen.getByDisplayValue("123456")).toBeTruthy();
  await tap("Join");
  await tap("Begin round 1");
  await fireEvent(screen.getByLabelText("Cell 1 of 5"), "load");
  await tap("Uninfected");
  expect(screen.queryByText(/Dataset ·/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Parasitized" })).toBeNull();
  await tap("Reveal");
  expect(screen.getByText(/Dataset · Uninfected/)).toBeTruthy();
  expect(screen.getByText(/0.20%/)).toBeTruthy();
  await tap("Next cell");
  expect(screen.getByText(/You 1\s+·\s+AI 0/)).toBeTruthy();
});

test("challenge counts each answer and completes in five", async () => {
  await render(<Learn tool="challenge" />);
  await tap("Higher confidence");
  for (let n = 1; n <= 5; n++) {
    expect(screen.getByRole("button", { name: "Uninfected" })).toBeDisabled();
    await fireEvent(screen.getByLabelText(`Cell ${n} of 5`), "load");
    await tap("Uninfected");
    await tap(n === 5 ? "See scores" : "Next cell");
  }
  expect(screen.getByText("You won")).toBeTruthy();
  expect(screen.getByText(/You 5\s+·\s+AI 0/)).toBeTruthy();
});

test("academy saves progress and recommends the missed concept after the first pass", async () => {
  await render(<Learn tool="academy" />);
  await tap("Cell boundaries");
  await tap("Make spots brighter");
  expect(loadProgress().border).toEqual({ hits: 0, attempts: 1 });
  for (const choice of ["Inside the eroded mask", "Morphological opening", "Computed measurements"]) {
    await tap("Continue lessons");
    await tap(choice);
  }
  expect(practiceOrder(loadProgress())[0]).toBe("border");
  await tap("Practice weakest topic");
  expect(screen.getByText("Why shrink the cell mask slightly?")).toBeTruthy();
});

test("the generated client accepts complete teaching cases and rejects duplicate files", async () => {
  const api = jest.spyOn(global, "fetch");
  const respond = (items: Cell[]) => api.mockResolvedValueOnce({
    status: 200, ok: true, headers: { get: () => "application/json" }, json: async () => ({ items }),
  } as unknown as Response);
  try {
    respond(mockCells);
    await expect(loadTeaching()).resolves.toEqual(mockCells);
    expect(api).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/teaching$/), expect.objectContaining({ method: "GET" }));
    respond([...mockCells, mockCells[0]]);
    await expect(loadTeaching()).rejects.toThrow("Invalid teaching data");
  } finally {
    api.mockRestore();
  }
});
