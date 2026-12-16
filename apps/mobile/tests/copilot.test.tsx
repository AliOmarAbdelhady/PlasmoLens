import "@/lib/i18n";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ar, en } from "@plasmolens/i18n";
import { icons } from "@/components/Studio";
import { CopilotLink } from "@/components/CopilotLink";
import Copilot from "@/app/copilot";
import { findTopics, nameFor, screens, topics } from "@/lib/copilot";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  router: { push: (route: unknown) => mockPush(route), navigate: (route: unknown) => mockNavigate(route) },
}));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("expo-updates", () => ({}));
jest.mock("expo-file-system", () => ({
  Paths: { document: "doc" },
  File: class {
    exists = false;
  },
}));

test("every Studio tool and screen has a searchable bilingual explanation", () => {
  expect(new Set(topics)).toEqual(new Set([...Object.keys(icons), ...Object.keys(screens)]));
  for (const topic of topics)
    for (const strings of [en, ar]) {
      expect(strings.copilot.guide[topic]).toBeTruthy();
      expect(findTopics(nameFor(topic, strings))[0]).toBe(topic);
    }
});
test.each([
  ["How can I zoom in on a cell?", "microscope"],
  ["كيف أُغَيِّر اللُّغَة؟", "settings"],
  ["Where can I export a PDF?", "history"],
  ["عايز ألعب مع أصدقائي", "live"],
  ["ابدأ تحليل صورة", "analyse"],
  ["QR", "booth"],
  ["الوضْع اللّيلي", "settings"],
  ["CSV", "batch"],
  ["عرض بدون انترنت", "competition"],
])("%s guides to %s", (q, topic) => expect(findTopics(q)[0]).toBe(topic));

test("guide opens the correct tool or screen and recovers from no matches", async () => {
  await render(<Copilot />);
  const input = screen.getByPlaceholderText(en.copilot.placeholder);
  await fireEvent.changeText(input, "qr");
  await fireEvent.press(screen.getByText(en.lab.booth));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/tool/[tool]", params: { tool: "booth" } });
  await fireEvent.changeText(input, "مظهر");
  await fireEvent.press(screen.getByText(en.mobile.settings));
  expect(mockNavigate).toHaveBeenCalledWith("/settings");
  await fireEvent.changeText(input, "xyzxyz");
  expect(screen.getByText(en.copilot.noMatch)).toBeTruthy();
  await fireEvent.press(screen.getByText(en.copilot.browse));
  expect(screen.getByText(en.lab.replay)).toBeTruthy();
});
test("shared home and Studio shortcut opens Copilot", async () => {
  await render(<CopilotLink />);
  await fireEvent.press(screen.getByText(en.copilot.launch));
  expect(mockPush).toHaveBeenCalledWith("/copilot");
});
