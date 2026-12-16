import i18n from "@/lib/i18n";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ar, en, askGuide } from "@plasmolens/i18n";
import { icons } from "@/components/Studio";
import { CopilotLink } from "@/components/CopilotLink";
import Copilot from "@/app/copilot";
import { findTopics, nameFor, screens, topics } from "@/lib/copilot";

jest.mock("@plasmolens/i18n", () => ({ ...jest.requireActual("@plasmolens/i18n"), askGuide: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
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

test("chat carries context, opens destinations and resets", async () => {
  const reply = { role: "assistant", content: "Scan a sample", topics: ["booth", "studio"], source: "groq" };
  const ask = askGuide as jest.Mock;
  ask
    .mockResolvedValueOnce(reply)
    .mockResolvedValueOnce({
      role: "assistant",
      content: "Change the theme",
      topics: ["settings"],
      source: "local",
    });
  await render(<Copilot />);
  const input = screen.getByPlaceholderText(en.chat.placeholder);
  await fireEvent.changeText(input, "qr");
  await fireEvent.press(screen.getByText(en.chat.send));
  await fireEvent.press(await screen.findByText(en.lab.booth));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/tool/[tool]", params: { tool: "booth" } });
  await fireEvent.press(
    screen.getByRole("link", { name: en.copilot.open.replace("{{name}}", en.directory.title) }),
  );
  expect(mockNavigate).toHaveBeenCalledWith("/directory");
  await fireEvent.changeText(input, "مظهر");
  await fireEvent.press(screen.getByText(en.chat.send));
  await fireEvent.press(await screen.findByText(en.mobile.settings));
  expect(mockNavigate).toHaveBeenCalledWith("/settings");
  expect(ask).toHaveBeenLastCalledWith(
    expect.any(String),
    "en",
    [{ role: "user", content: "qr" }, reply, { role: "user", content: "مظهر" }],
    expect.anything(),
  );
  expect(screen.getByText(en.chat.local)).toBeTruthy();
  expect(screen.getByText(en.chat.groq)).toBeTruthy();
  await fireEvent.press(screen.getByText(en.chat.reset));
  expect(screen.queryByText(reply.content)).toBeNull();
});
test("Arabic suggestion sends in Arabic and can be cancelled", async () => {
  await i18n.changeLanguage("ar");
  const ask = askGuide as jest.Mock;
  ask.mockReturnValueOnce(new Promise(() => {}));
  await render(<Copilot />);
  await fireEvent.press(screen.getByText(ar.lab.microscope));
  expect(ask.mock.calls.at(-1)[1]).toBe("ar");
  await fireEvent.press(screen.getByText(ar.chat.cancel));
  expect(ask.mock.calls.at(-1)[3].aborted).toBe(true);
  expect(screen.getByDisplayValue(ar.lab.microscope)).toBeTruthy();
});
beforeEach(async () => {
  await i18n.changeLanguage("en");
});
test("shared home and Studio shortcut opens Copilot", async () => {
  await render(<CopilotLink />);
  await fireEvent.press(screen.getByText(en.copilot.launch));
  expect(mockPush).toHaveBeenCalledWith("/copilot");
});
