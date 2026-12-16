/**
 * Guard: components and routes take every colour, type size, shadow and visible string from the
 * Tailwind theme (src/styles.css → @plasmolens/tokens) and i18n (@plasmolens/i18n).
 * The logo artwork (Icons.tsx LogoMark) keeps its fixed brand colours.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, test } from "vitest";

const ROOT = join(__dirname, "..");
const SKIP_DIRS = new Set(["test"]);
const ALLOWED = new Set(["components/Icons.tsx", "routeTree.gen.ts"]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return SKIP_DIRS.has(n) ? [] : files(p);
    return /\.tsx?$/.test(n) ? [p] : [];
  });
}

const RULES: [string, RegExp][] = [
  ["hex colour", /#[0-9A-Fa-f]{3,8}\b(?![\w-])/],
  ["rgb()/hsl() colour", /\b(rgba?|hsla?)\(/],
  ["raw font size", /text-\[\d+(px|rem)\]/],
  ["raw shadow", /shadow-\[/],
  ["raw line-height, tracking or radius", /\b(leading|tracking|rounded)-\[/],
  ["white/black utility", /\b(bg|text|border|ring|fill|stroke)-(white|black)\b/],
  ["literal text in JSX", />\s*[A-Za-z][A-Za-z ,.'!?-]{2,}\s*[<{]/],
  // A JSX text child on its own line: words (maybe followed by {expr}), no code punctuation.
  ["literal text line in JSX", /^(?!.*[:;=()]|.*[,{]\s*$|\s*(import|export|return|try|else|type|interface|const|let|case|default)\b)\s*[A-Za-z][A-Za-z,.'!?-]*(\s+[A-Za-z·{][^\s]*)+\s*(<\/|$)/],
  ["literal user-facing prop", /\b(title|placeholder|aria-label|alt|label)=["'][A-Za-z]/],
];

test.each(files(ROOT).map((f) => [relative(ROOT, f), f]))("%s has no hard-coded styles or English text", (rel, file) => {
  if (ALLOWED.has(rel)) return;
  const hits = readFileSync(file, "utf8").split("\n").flatMap((line, i) =>
    /^\s*(\/\/|\*)/.test(line) ? [] :
    RULES.filter(([, re]) => re.test(line)).map(([what]) => `${rel}:${i + 1} ${what}: ${line.trim()}`));
  expect(hits).toEqual([]);
});
