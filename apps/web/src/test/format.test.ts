import { featureValue, pct } from "@plasmolens/domain";

test("percent uses Western digits in Arabic", () => {
  expect(pct(0.932, "en")).toBe("93%");
  expect(pct(0.932, "ar")).toMatch(/93/);
});

test("feature values: ratios and histogram bins as %, counts as integers", () => {
  expect(featureValue("spot_area_ratio", 0.0365, "en")).toBe("3.7%");
  expect(featureValue("hist_lab_a_5", 0.007, "en")).toBe("0.7%");
  expect(featureValue("n_spots", 2, "en")).toBe("2");
  expect(featureValue("glcm_contrast", 0.1703, "en")).toBe("0.170");
  expect(featureValue("x", null, "en")).toBe("–");
});
