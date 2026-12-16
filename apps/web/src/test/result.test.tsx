import type { AnalysisResult } from "@plasmolens/api-client";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "@/i18n";
import { StepRail, VerdictPlate } from "@/components/result/Result";
import type { HistoryEntry } from "@/lib/history";
import fixture from "./fixtures/analysis.json";

// Real API response for a training cell (images replaced by 1-px placeholders).
const result = fixture as unknown as AnalysisResult;
const entry = (r: AnalysisResult): HistoryEntry => ({ id: "1", createdAt: "2026-12-12T00:00:00Z", filename: "cell.png", image: "data:,", result: r });
const wrap = (ui: React.ReactNode) => render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);

beforeEach(() => i18n.changeLanguage("en"));

test("verdict plate shows decision with icon, probability and reason", () => {
  wrap(<VerdictPlate entry={entry(result)} />);
  expect(screen.getByRole("heading", { name: /Parasitized/ })).toBeInTheDocument();
  expect(screen.getByText(/93% probability of parasite/)).toBeInTheDocument();
  expect(screen.getByText(/2 dark-purple spots were found/)).toBeInTheDocument();
  expect(screen.queryByText(/Borderline/)).not.toBeInTheDocument();
});

test("borderline results are visibly different", () => {
  wrap(<VerdictPlate entry={entry({ ...result, borderline: true, probability_parasitized: 0.51 })} />);
  expect(screen.getByText("Borderline — check it yourself")).toBeInTheDocument();
});

test("step rail shows all 8 pipeline steps in order (RULES §5)", () => {
  wrap(<StepRail steps={result.steps!} />);
  const names = screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"));
  expect(names).toEqual(["Original", "Enhanced", "Cell mask", "Eroded mask", "Purple mask", "Opened mask", "Edges", "Spots"].map((n) => `Enlarge step: ${n}`));
});

test("Arabic switches the document to RTL", async () => {
  await i18n.changeLanguage("ar");
  expect(document.documentElement.dir).toBe("rtl");
  expect(document.documentElement.lang).toBe("ar");
});
