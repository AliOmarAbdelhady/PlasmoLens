import { ar } from "@plasmolens/i18n";
import { en } from "@plasmolens/i18n";

// Every English string has an Arabic one (plural suffixes collapse to their base key).
function keys(o: object, prefix = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k.replace(/_(zero|one|two|few|many|other)$/, "")}`]);
}

test("Arabic covers every English key and adds none", () => {
  const e = new Set(keys(en));
  const a = new Set(keys(ar));
  expect([...e].filter((k) => !a.has(k))).toEqual([]);
  expect([...a].filter((k) => !e.has(k))).toEqual([]);
});

test("interpolation variables match between languages", () => {
  const vars = (s: string) => [...s.matchAll(/{{(\w+)}}/g)].map((m) => m[1]).filter((v) => v !== "count").sort();
  const flat = (o: object, p = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) =>
    typeof v === "object" ? flat(v, `${p}${k}.`) : [[`${p}${k}`, String(v)] as [string, string]]);
  const arMap = new Map(flat(ar));
  for (const [k, v] of flat(en)) {
    const base = k.replace(/_(one|other)$/, "");
    const other = arMap.get(k) ?? arMap.get(base) ?? arMap.get(`${base}_other`);
    if (other !== undefined) expect(vars(other), k).toEqual(vars(v));
  }
});

// i18next shows the raw key when a string is empty, so an empty string is never a valid translation.
test("no string is empty in either language", () => {
  const blank = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? blank(v, `${p}${k}.`) : String(v).trim() ? [] : [`${p}${k}`]);
  expect(blank(en)).toEqual([]);
  expect(blank(ar)).toEqual([]);
});
