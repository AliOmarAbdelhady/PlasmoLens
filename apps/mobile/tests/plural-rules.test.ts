import { ar, en } from "@plasmolens/i18n";
import { createInstance } from "i18next";
import { cardinal, installPluralRules } from "@/lib/plural-rules";

test("CLDR Arabic and English cardinal categories", () => {
  expect([0, 1, 2, 3, 10, 11, 99, 100, 102, 103, 111].map((n) => cardinal("ar", n)))
    .toEqual(["zero", "one", "two", "few", "few", "many", "many", "other", "other", "few", "many"]);
  expect(cardinal("ar", 2.5)).toBe("other");
  expect([0, 1, 2].map((n) => cardinal("en", n))).toEqual(["other", "one", "other"]);
});

test("with no native Intl.PluralRules (as on Hermes), plurals still resolve", async () => {
  const native = Intl.PluralRules;
  // Simulate Hermes: the engine has no PluralRules.
  (Intl as unknown as { PluralRules?: unknown }).PluralRules = undefined;
  try {
    installPluralRules();
    const i18n = createInstance();
    await i18n.init({ resources: { en: { translation: en }, ar: { translation: ar } }, lng: "ar", fallbackLng: "en" });
    expect(i18n.t("reason.spots_found", { count: 2, ratio: "3.6%" })).toContain("بقعتين");
    expect(i18n.t("reason.spots_found", { count: 5, ratio: "3.6%" })).toContain("5 بقع");
    expect(i18n.t("reason.spots_found", { count: 1, ratio: "1%", lng: "en" })).toMatch(/^1 dark-purple spot was/);
    expect(i18n.t("mobile.clearBody", { count: 3, lng: "en" })).toMatch(/^3 results/);
  } finally {
    (Intl as unknown as { PluralRules: unknown }).PluralRules = native;
  }
});

test("a correct native implementation is left alone", () => {
  const native = Intl.PluralRules;
  installPluralRules();
  expect(Intl.PluralRules).toBe(native);
});
