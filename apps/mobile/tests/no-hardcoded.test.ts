/**
 * Guard: components and screens take every colour, font, weight and visible string from the
 * theme (src/lib/theme.ts → @plasmolens/tokens) and i18n (@plasmolens/i18n). Only the theme
 * file may contain raw values.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(__dirname, "..", "src");
const ALLOWED = new Set(["lib/theme.ts"]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?)$/.test(n) ? [p] : [];
  });
}

const RULES: [string, RegExp][] = [
  ["hex colour", /["'`]#[0-9A-Fa-f]{3,8}["'`]/],
  ["rgb()/hsl() colour", /\b(rgba?|hsla?)\(/],
  ["fontFamily literal", /fontFamily:\s*["'`]/],
  ["fontSize literal", /fontSize:\s*\d/],
  ["fontWeight literal", /fontWeight:\s*["'`]?\d/],
  ["borderRadius literal", /borderRadius:\s*\d/],
  ["spacing literal (use space.*)", /\b(padding|margin|gap|rowGap|columnGap)[A-Za-z]*:\s*\d/],
  ["opacity literal", /opacity:[^,}]*\b0?\.\d/],
  ["literal text in JSX", />\s*[A-Za-z][A-Za-z ,.'!?-]{2,}\s*[<{]/],
  // A JSX text child on its own line: words (maybe followed by {expr}), no code punctuation.
  ["literal text line in JSX", /^(?!.*[:;=()]|.*[,{]\s*$|\s*(import|export|return|try|else|type|interface|const|let|case|default)\b)\s*[A-Za-z][A-Za-z,.'!?-]*(\s+[A-Za-z·{][^\s]*)+\s*(<\/|$)/],
  ["literal user-facing prop", /\b(title|placeholder|accessibilityLabel|accessibilityHint|label)[=:]\s*["'][A-Za-z]/],
];

test.each(files(ROOT).map((f) => [relative(ROOT, f), f]))("%s has no hard-coded styles or English text", (rel, file) => {
  if (ALLOWED.has(rel)) return;
  const hits = readFileSync(file, "utf8").split("\n").flatMap((line, i) =>
    line.trim().startsWith("//") || line.trim().startsWith("*") ? [] :
    RULES.filter(([, re]) => re.test(line)).map(([what]) => `${rel}:${i + 1} ${what}: ${line.trim()}`));
  expect(hits).toEqual([]);
});
