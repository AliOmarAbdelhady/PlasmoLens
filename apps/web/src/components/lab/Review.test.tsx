import { analyse, type BatchResult } from "@plasmolens/api-client";
import type { HistoryEntry } from "@plasmolens/domain";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { vi } from "vitest";
import i18n from "@/i18n";
import fixture from "@/test/fixtures/analysis.json";
import Review from "./Review";
import { currentReview, matches, passport, startReview } from "./reviewSession";

vi.mock("@tanstack/react-router", () => ({ Link: "a" }));
vi.mock("@plasmolens/api-client", () => ({ analyse: vi.fn() }));
vi.mock("@/lib/history", () => ({ dataUrlToBlob: async () => new Blob(["demo"]) }));

const entry: HistoryEntry = {
  id: "saved", filename: "test.png", image: "data:image/png;base64,AA==",
  createdAt: "2026-12-16T00:00:00Z", result: fixture as unknown as HistoryEntry["result"],
};

function mount(tool: string) {
  return render(<I18nextProvider i18n={i18n}><QueryClientProvider client={new QueryClient()}>
    <Review tool={tool} entry={entry} />
  </QueryClientProvider></I18nextProvider>);
}

beforeEach(() => i18n.changeLanguage("en").then(() => {}));

test("queue prioritises errors, keeps notes for the original index and clears them on replacement", () => {
  const batch = { items: [
    { index: 0, filename: "clear", result: { ...entry.result, reliable: true, borderline: false } },
    { index: 1, filename: "warning", result: { ...entry.result, reliable: false } },
    { index: 2, filename: "failed", error: { code: "invalid", title: "Invalid photo" } },
  ] } as unknown as BatchResult;
  startReview(batch, []);
  mount("queue");
  expect(screen.getByText("failed")).toBeVisible();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "check" } });
  fireEvent.click(screen.getByText("Mark reviewed"));
  expect(screen.getByText("warning")).toBeVisible();
  expect(screen.getByText("Next")).toBeDisabled();
  fireEvent.click(screen.getByText("All cells"));
  expect(screen.getByRole("textbox")).toHaveValue("check");
  expect(currentReview()?.annotations[2]).toEqual({ note: "check", done: true });
  startReview(batch, []);
  expect(currentReview()?.annotations).toEqual({});
});

test("passport verifies only on request and excludes images from JSON", async () => {
  vi.mocked(analyse).mockResolvedValueOnce(entry.result);
  mount("passport");
  expect(analyse).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Run again and verify"));
  expect(await screen.findByText(/measurements and prediction match/)).toBeVisible();
  expect(matches(entry.result, { ...entry.result, pipeline_hash: "different" })).toBe(false);
  expect(passport(entry)).not.toHaveProperty("image");
  expect(passport(entry)).not.toHaveProperty("steps");
});

test.each(["en", "ar"])("discovery reveals the measured training-validation drop in %s", async lang => {
  await i18n.changeLanguage(lang);
  mount("discovery");
  fireEvent.click(screen.getByText(i18n.t("lab.hist")));
  expect(screen.getByRole("status")).toHaveTextContent("0.255");
  expect(screen.getAllByRole("listitem")).toHaveLength(6);
});
