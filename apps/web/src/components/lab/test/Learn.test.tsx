import type { HistoryEntry } from "@plasmolens/domain";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { vi } from "vitest";
import i18n from "@/i18n";
import { history } from "@/lib/history";
import fixture from "@/test/fixtures/analysis.json";
import Learn from "../Learn";

const entry = {
  id: "one",
  createdAt: new Date().toISOString(),
  filename: "a.png",
  image: "data:image/png;base64,a",
  result: fixture,
} as unknown as HistoryEntry;
function mount(tool: string) {
  const client = new QueryClient();
  client.setQueryData(
    ["teaching"],
    Array.from({ length: 5 }, (_, i) => ({
      file: i + ".png",
      label: "Uninfected",
      decision: "Parasitized",
      probability_parasitized: 0.7,
      n_spots: 2,
      spot_area_ratio: 0.04,
    })),
  );
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <Learn tool={tool} entry={entry} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
beforeEach(async () => {
  await i18n.changeLanguage("en");
  vi.stubGlobal("fetch", async () => {
    throw new Error("Offline");
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  history.clear();
  localStorage.removeItem("plasmolens.academy.v1");
});
test("replay advances, scrubs to components, and finishes", () => {
  vi.useFakeTimers();
  mount("replay");
  click("Play");
  act(() => vi.advanceTimersByTime(2100));
  expect(screen.getByText("Enhanced")).toBeVisible();
  fireEvent.change(screen.getByRole("slider"), { target: { value: "14" } });
  expect(screen.getByText("Spots")).toBeVisible();
  click("Play");
  act(() => vi.advanceTimersByTime(6200));
  expect(screen.getByText("Parasitized")).toBeVisible();
});
test("offline presenter sees saved training demos only", async () => {
  history.add(entry);
  history.add({ ...entry, id: "two", truth: "Uninfected" });
  mount("competition");
  await screen.findByText("Analysis service unavailable");
  click("Present");
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(screen.queryByText("Next case")).toBeNull();
  click("End show");
});
test("academy progress survives remount and translates", async () => {
  const view = mount("academy");
  click("Continue lessons");
  click("Exclude the dark rim");
  view.unmount();
  mount("academy");
  expect(screen.getByText(/1 of 1 correct/)).toBeVisible();
  await act(async () => {
    await i18n.changeLanguage("ar");
  });
  expect(screen.getByText("حدود الخلية")).toBeVisible();
});
test("each of five guesses is scored against the training label", () => {
  mount("challenge");
  click("Mixed difficulty");
  for (let i = 0; i < 5; i++) {
    expect(screen.getByRole("button", { name: "Uninfected" })).toBeDisabled();
    fireEvent.load(screen.getByRole("img"));
    expect(screen.getByRole("button", { name: "Uninfected" })).toBeEnabled();
    click("Uninfected");
    click(i === 4 ? "See scores" : "Next cell");
  }
  expect(screen.getByText("You won")).toBeVisible();
  expect(screen.getByText(/You 5 · AI 0/)).toBeVisible();
});
