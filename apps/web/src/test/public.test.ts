// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { en } from "@plasmolens/i18n";

const web = join(__dirname, "../..");
const read = (path: string) => readFileSync(join(web, path), "utf8");
const site = "https://plasmolens.pages.dev";

test("the sitemap lists only real pages and robots.txt points to it", () => {
  const pages = [...read("public/sitemap.xml").matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => new URL(m[1]));
  expect(pages.length).toBeGreaterThan(5);
  for (const { origin, pathname } of pages) {
    expect(origin).toBe(site);
    expect(Object.keys(en.titles)).toContain(pathname.slice(1) || "home");
  }
  expect(read("public/robots.txt")).toContain(`Sitemap: ${site}/sitemap.xml`);
});

test("the link preview image exists and has an absolute address", () => {
  const image = read("index.html").match(/property="og:image" content="(.+?)"/)?.[1] ?? "";
  expect(image.startsWith(site)).toBe(true);
  expect(existsSync(join(web, "public", new URL(image).pathname))).toBe(true);
});
