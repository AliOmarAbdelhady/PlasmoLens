import { expect, test } from "@playwright/test";

for (const lang of ["en", "ar"]) {
  test(`Copilot follows up, navigates, cancels and falls back locally in ${lang}`, async ({ page }) => {
    await page.addInitScript((code) => localStorage.setItem("plasmolens.lang", code), lang);
    const sent: { language: string; messages: { role: string; content: string }[] }[] = [];
    await page.route("**/api/v1/copilot", async (route) => {
      const body = route.request().postDataJSON();
      sent.push(body);
      const question = body.messages.at(-1).content;
      if (question === "microscope") return route.abort();
      if (question === "wait") return;
      await route.fulfill({ json: { content: "Sample response " + sent.length, topics: ["replay"] } });
    });
    await page.goto("/copilot");
    const box = page.getByRole("textbox");
    const send = async (msg: string) => {
      await box.fill(msg);
      await box.press("Enter");
    };
    await send("hello");
    await expect(page.getByText("Sample response 1")).toBeVisible();
    await send("more");
    await expect(page.getByText("Sample response 2")).toBeVisible();
    expect(sent[1]).toEqual({
      language: lang,
      messages: [
        { role: "user", content: "hello" },
        { role: "assistant", content: "Sample response 1" },
        { role: "user", content: "more" },
      ],
    });
    await page.locator("[data-tool=replay]").last().click();
    await expect(page).toHaveURL(/studio\?tool=replay/);
    await page.goBack();
    await expect(page.getByText("Sample response 2")).toBeVisible();
    await send("wait");
    await page.getByRole("button", { name: lang === "en" ? "Cancel" : "إلغاء" }).click();
    await expect(box).toHaveValue("wait");
    await page.getByRole("button", { name: lang === "en" ? "New chat" : "محادثة جديدة" }).click();
    await send("microscope");
    await expect(page.getByRole("log").locator("[data-tool=microscope]").first()).toBeVisible();
    expect(sent.at(-1)?.messages).toEqual([{ role: "user", content: "microscope" }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.getByRole("searchbox").fill("مجهر");
    await page.getByRole("searchbox").press("Enter");
    await expect(page).toHaveURL(/studio\?tool=microscope/);
  });
}
