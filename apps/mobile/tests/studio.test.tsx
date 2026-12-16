import "@/lib/i18n";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { icons, ToolList } from "@/components/Studio";
import { ar, en } from "@plasmolens/i18n";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...args:unknown[])=>mockPush(...args) } }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("expo-updates", () => ({}));
jest.mock("expo-file-system", () => ({ Paths:{document:"doc"}, File:class {exists=false;} }));

test("all studio tools are reachable in short lists, each with English and Arabic text",async()=>{
  await render(<ToolList/>);
  const seen = new Set<string>();
  for (const group of ["Explore","Lab","Review","Learn"]) {
    await fireEvent.press(screen.getByRole("tab",{name:group}));
    expect(screen.getAllByRole("button")).toHaveLength(group==="Learn"?5:4);
    for(const button of screen.getAllByRole("button")){
      await fireEvent.press(button);
      const target=mockPush.mock.calls.at(-1)?.[0];
      expect(target.pathname).toBe("/tool/[tool]");
      const key=target.params.tool as keyof typeof icons;
      expect(en.lab[key]).toBeTruthy();
      expect(ar.lab[key]).toBeTruthy();
      seen.add(key);
    }
  }
  expect(seen).toEqual(new Set(Object.keys(icons)));
});

test("result actions reuse the current cell and omit unrelated tools",async()=>{
  await render(<ToolList id="saved"/>);
  await fireEvent.press(screen.getByText("Evidence explorer"));
  expect(mockPush).toHaveBeenLastCalledWith({pathname:"/tool/[tool]",params:{tool:"evidence",id:"saved"}});
  await fireEvent.press(screen.getByText("Review"));
  expect(screen.queryByText("Review queue")).toBeNull();
  expect(screen.queryByText("Learn")).toBeNull();
});
