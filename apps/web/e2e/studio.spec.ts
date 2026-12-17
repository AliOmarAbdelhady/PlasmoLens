import { expect, test } from "@playwright/test";

test("home and navigation expose the entire directory and Copilot",async({page})=>{
  await page.goto("/");
  await page.getByRole("main").getByRole("link",{name:"All features"}).click();
  const cards=page.locator("main [data-tool]");
  await expect(cards).toHaveCount(24);
  const destinations=await cards.evaluateAll(links=>links.map(link=>link.getAttribute("href")));
  expect(new Set(destinations).size).toBe(24);
  await page.getByRole("combobox").click();
  await page.getByRole("option",{name:"Learn",exact:true}).click();
  await expect(cards).toHaveCount(5);
  await page.getByRole("link",{name:"Chat with Copilot"}).click();
  await page.getByRole("searchbox").fill("مجهر");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByRole("heading",{level:1})).toHaveText("Virtual microscope");
  await page.getByRole("button",{name:"Try a training example"}).click();
  await expect(page.getByText("Change cell")).toBeVisible();
  await page.getByRole("main").getByRole("link",{name:"All features",exact:true}).click();
  await page.locator('[data-tool="replay"]').click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("AI Rewind");
  await expect(page.getByText("Change cell")).toBeVisible();
});
test("Arabic feature links stay within the viewport",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("plasmolens.lang","ar"));
  await page.goto("/studio");
  await expect(page.locator("html")).toHaveAttribute("dir","rtl");
  await expect(page.locator('[data-tool="live"]')).toHaveAttribute("href","/live");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
  await page.locator('[data-tool="copilot"]').click();
  await page.getByRole("searchbox").fill("heatmap");
  await expect(page.locator('[data-tool="heatmap"]')).toHaveAttribute("href","/studio?tool=heatmap");
});

for (const language of ["en","ar"]) {
  test(`Category menu supports keyboard navigation and dismissal in ${language}`, async ({ page }) => {
    await page.addInitScript(lang => localStorage.setItem("plasmolens.lang",lang),language);
    await page.goto("/studio");
    const trigger=page.getByRole("combobox");
    await trigger.click();
    const choices=page.getByRole("option");
    await expect(choices.first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(choices.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(choices.nth(1)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main [data-tool]")).toHaveCount(4);
    await trigger.click();
    await expect(choices.nth(1)).toHaveAttribute("aria-selected","true");
    const menu=await page.getByRole("listbox").boundingBox();
    expect(menu!.x).toBeGreaterThanOrEqual(0);
    expect(menu!.x+menu!.width).toBeLessThanOrEqual(page.viewportSize()!.width+1);
    await choices.nth(4).click();
    await expect(page.locator("main [data-tool]")).toHaveCount(5);
  });
}
