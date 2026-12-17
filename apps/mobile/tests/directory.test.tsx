import i18n from "@/lib/i18n";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ar, en, nameFor, topics } from "@plasmolens/i18n";
import Directory from "@/app/directory";
import { screens } from "@/lib/copilot";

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

test.each(["en", "ar"])("directory routes all 24 named features in %s", async (lang) => {
  await i18n.changeLanguage(lang);
  const strings = lang === "ar" ? ar : en;
  await render(<Directory />);
  expect(screen.getAllByRole("link")).toHaveLength(24);
  for (const item of topics) {
    if (item === "studio") continue;
    await fireEvent.press(screen.getByRole("link", { name: nameFor(item, strings) }));
    if (item in screens) expect(mockNavigate).toHaveBeenLastCalledWith(screens[item as keyof typeof screens]);
    else expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/tool/[tool]", params: { tool: item } });
  }
  await fireEvent.press(screen.getByRole("link", { name: strings.copilot.title }));
  expect(mockPush).toHaveBeenLastCalledWith("/copilot");
});
test("combine category and cross-language search then recover from empty results", async () => {
  await i18n.changeLanguage("en");
  await render(<Directory />);
  await fireEvent.press(screen.getByLabelText(en.directory.filter));
  await fireEvent.press(screen.getByText(en.lab.learn));
  expect(screen.getAllByRole("link")).toHaveLength(5);
  await fireEvent.changeText(screen.getByLabelText(en.directory.guide), "مجهر");
  expect(screen.getByText(en.copilot.noMatch)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(en.directory.filter));
  await fireEvent.press(screen.getByText(en.directory.all));
  expect(screen.getByText(en.lab.microscope)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(en.copilot.clear));
  expect(screen.getAllByRole("link")).toHaveLength(24);
});

test("closing the category menu preserves the current filter", async () => {
  await i18n.changeLanguage("en");
  await render(<Directory />);
  const open = () => fireEvent.press(screen.getByLabelText(en.directory.filter));
  await open();
  await fireEvent.press(screen.getByRole("radio", {name:en.lab.learn}));
  await open();
  expect(screen.getByRole("radio", {name:en.lab.learn, checked:true})).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", {name:en.common.close}));
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.getAllByRole("link")).toHaveLength(5);
});
