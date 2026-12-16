// The verdict plate shows decision + icon (never colour alone), the borderline cue, the reason,
// and the dataset label check for demo cells.
import "@/lib/i18n";
import type { AnalysisResult } from "@plasmolens/api-client";
import { render, screen } from "@testing-library/react-native";
import fixture from "../../web/src/test/fixtures/analysis.json";
import { QualityWarnings, VerdictPlate } from "@/components/Result";

jest.mock("expo-file-system", () => ({
  File: class { exists = false; textSync() { return ""; } write() {} },
  Directory: class {},
  Paths: { document: {}, cache: {} },
}));
jest.mock("expo-updates", () => ({ reloadAsync: jest.fn() }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));

const base = fixture as unknown as AnalysisResult;
const entry = (r: AnalysisResult, truth?: "Parasitized" | "Uninfected") =>
  ({ id: "1", createdAt: "2026-12-13T00:00:00Z", filename: "cell.png", image: "file:///cell.png", truth, result: r });

test("confident result: decision, probability and reason", async () => {
  await render(<VerdictPlate entry={entry({ ...base, borderline: false })} />);
  expect(screen.getByRole("header").props.children).toBe(base.decision);
  expect(screen.queryByText("Borderline — check it yourself")).toBeNull();
  expect(screen.getByText(/probability of parasite/)).toBeTruthy();
});

test("borderline result is visibly different and says so in words", async () => {
  await render(<VerdictPlate entry={entry({ ...base, borderline: true }, base.decision as "Parasitized")} />);
  expect(screen.getByText("Borderline — check it yourself")).toBeTruthy();
  expect(screen.getByText(/The model agrees/)).toBeTruthy();
});

test("quality warnings are listed when present", async () => {
  await render(<QualityWarnings result={{ ...base, quality: [{ code: "blurry", text: "x" }] } as AnalysisResult} />);
  expect(screen.getByText("This result may be unreliable")).toBeTruthy();
  expect(screen.getByText(/blurrier/)).toBeTruthy();
});
