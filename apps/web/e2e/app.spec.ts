import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGES = ["/", "/analyse", "/demo", "/batch", "/history", "/model"];

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function analyseDemo(page: Page, index = 0) {
  await page.goto("/demo");
  await page.locator("main li button").nth(index).click();
  await page.waitForURL(/\/result\//);
  await expect(page.getByRole("heading", { level: 2, name: /Parasitized|Uninfected/ })).toBeVisible();
  // let the one entrance animation finish (axe reads mid-fade opacity as low contrast)
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  await page.waitForTimeout(700);
}

for (const path of PAGES) {
  test(`${path} has no WCAG 2.2 AA violations (light)`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await axe(page);
  });
}

test("demo cell → result with decision, 8 steps and evidence", async ({ page }) => {
  await analyseDemo(page);
  await expect(page.getByRole("button", { name: /^Enlarge step/ })).toHaveCount(8);
  await expect(page.getByRole("heading", { name: "Why: what the measurements say" })).toBeVisible();
  await expect(page.getByText(/Not a medical diagnosis/)).toBeVisible();
  await axe(page);
  await page.getByRole("button", { name: "Enlarge step: Purple mask" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("result is kept in on-device history", async ({ page }) => {
  await analyseDemo(page, 1);
  await page.goto("/history");
  await expect(page.locator("main ul li")).toHaveCount(1);
});

test("Arabic is right-to-left and translated", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to Arabic" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("خلية دم حمراء");
  await axe(page);
});

test("dark mode result has no contrast violations", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  await analyseDemo(page);
  await axe(page);
  await ctx.close();
});

test("glass chrome falls back to solid with reduced transparency", async ({ page }) => {
  await page.goto("/");
  const bar = page.locator(".pl-glass").first();
  // Reduced transparency is not emulated by Playwright; check the CSS fallback rule ships instead.
  const css = await page.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join("\n"));
  expect(css).toContain("prefers-reduced-transparency");
  expect(await bar.count()).toBeGreaterThan(0); // the tab bar (glass) is always in the DOM
});

test("cell images are never blurred, filtered or glassed", async ({ page }) => {
  await analyseDemo(page);
  const bad = await page.evaluate(() => [...document.querySelectorAll(".specimen img, .specimen")].filter((el) => {
    const s = getComputedStyle(el);
    return s.filter !== "none" || s.backdropFilter !== "none" || el.closest(".pl-glass");
  }).length);
  expect(bad).toBe(0);
});

test("batch on the 20 demo cells gives a parasitemia summary", async ({ page }) => {
  await page.goto("/batch");
  await page.getByRole("button", { name: "Use the 20 demo cells" }).click();
  await expect(page.getByText(/parasitemia$/)).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("tbody tr")).toHaveCount(20);
});

test("keyboard: upload control shows focus; step dialog returns focus on Esc", async ({ page }, info) => {
  test.skip(info.project.name === "iphone", "keyboard flow is desktop-only");
  await page.goto("/analyse");
  await page.locator('input[type="file"]').focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const outline = await page.locator('label[for]').filter({ hasText: "Choose an image" })
    .evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe("solid");
  await analyseDemo(page);
  const tile = page.getByRole("button", { name: "Enlarge step: Edges" });
  await tile.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(tile).toBeFocused();
});
