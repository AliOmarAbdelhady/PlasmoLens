import { ar, en } from "@plasmolens/i18n";
import { groups } from "@/components/lab/Catalog";
import { titleKey } from "@/lib/title";

const read = (o: object, key: string) => key.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown>)?.[k], o);

test("pages, results and unknown addresses get their own title", () => {
  expect(titleKey("/")).toBe("titles.home");
  expect(titleKey("/failures")).toBe("titles.failures");
  expect(titleKey("/failures/")).toBe("titles.failures");
  expect(titleKey("/result/abc")).toBe("titles.result");
  expect(titleKey("/studio")).toBe("titles.studio");
  expect(titleKey("/nope")).toBe("notFound.title");
  expect(titleKey("/toString")).toBe("notFound.title");
});

test.each(["/home", "/result", "/result/", "/result/a/b"])("%s does not exist, so it is titled as not found", (path) => {
  expect(titleKey(path)).toBe("notFound.title");
});

test("every Studio tool has a title in both languages", () => {
  for (const tool of [...Object.values(groups).flat(), "settings"]) {
    const key = titleKey("/studio", tool);
    expect(typeof read(en, key), key).toBe("string");
    expect(typeof read(ar, key), key).toBe("string");
  }
});
