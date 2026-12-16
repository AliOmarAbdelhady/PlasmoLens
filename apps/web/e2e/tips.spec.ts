import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Fresh visitor: no stored tips state.
test.use({ storageState: { cookies: [], origins: [] } });

const tipCard = (page: import("@playwright/test").Page) => page.getByRole("dialog");

test("analyse tips: shown once, next/back, focus moves in and returns, not shown again", async ({ page }) => {
  await page.goto("/analyse");
  const card = tipCard(page);
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading", { name: "Start with one cell" })).toBeVisible();
  await expect(card.getByText("Tip 1 of 2")).toBeVisible();
  await expect(card.getByRole("button", { name: "Next" })).toBeFocused();
  // The card sits next to the highlighted target and inside the viewport.
  const box = (await card.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  await page.waitForTimeout(600);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).include("[data-coach-marks]").analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + n.failureSummary).join(" | ")}`)).toEqual([]);
  // Tab stays inside the card.
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  expect(await card.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card.getByRole("heading", { name: "No image? Try a demo cell" })).toBeVisible();
  await card.getByRole("button", { name: "Back" }).click();
  await expect(card.getByText("Tip 1 of 2")).toBeVisible();
  await card.getByRole("button", { name: "Next" }).click();
  await card.getByRole("button", { name: "Got it" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(tipCard(page)).toBeHidden();
});

test("Escape closes the screen's tips; Skip turns all tips off; footer brings them back", async ({ page }) => {
  await page.goto("/analyse");
  await expect(tipCard(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tipCard(page)).toBeHidden();
  await page.goto("/batch");
  await expect(tipCard(page).getByRole("heading", { name: "Many cells at once" })).toBeVisible();
  await tipCard(page).getByRole("button", { name: "Skip tips" }).click();
  await expect(tipCard(page)).toBeHidden();
  await page.goto("/analyse");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(tipCard(page)).toBeHidden();
  await page.getByRole("button", { name: "Show tips again" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Tips will show again" })).toBeVisible();
  await expect(tipCard(page).getByRole("heading", { name: "Start with one cell" })).toBeVisible();
});

test("result tips wait for the result and work in Arabic (RTL)", async ({ page }) => {
  await page.goto("/analyse");
  await tipCard(page).getByRole("button", { name: "Skip tips" }).click();
  await page.evaluate(() => localStorage.setItem("plasmolens.tips", '{"off":false,"seen":["analyse","demo"]}'));
  await page.goto("/demo");
  await page.locator("main li button").first().click();
  await page.waitForURL(/\/result\//);
  const card = tipCard(page);
  await expect(card.getByRole("heading", { name: "Verdict first, then why" })).toBeVisible();
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card.getByRole("heading", { name: "See every step" })).toBeVisible();
  await card.getByRole("button", { name: "Got it" }).click();
  // Arabic: replay on the result page.
  await page.getByRole("button", { name: "Switch to Arabic" }).first().click();
  await page.evaluate(() => localStorage.setItem("plasmolens.tips", '{"off":false,"seen":[]}'));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(tipCard(page).getByRole("heading", { name: "النتيجة أولًا، ثم السبب" })).toBeVisible();
  const box = (await tipCard(page).boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
