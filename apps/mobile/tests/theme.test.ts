// WCAG 2.2 AA contrast for every text colour the app puts on its surfaces, both appearances,
// both platforms (iOS HIG palette and the Android M3 roles).
import { makeTheme } from "@/lib/theme";

function lum(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe.each(["ios", "android"] as const)("%s theme", (os) => {
  test.each(["light", "dark"] as const)("%s: text roles reach 4.5:1 on card and ground", (scheme) => {
    const { c } = makeTheme(scheme, os);
    for (const surface of [c.card, c.ground]) {
      for (const fg of [c.text, c.text2, c.accent, c.para, c.uninf]) expect(ratio(fg, surface)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(c.warn, c.warnWash)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.onTonal, c.tonal)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.danger, c.card)).toBeGreaterThanOrEqual(4.5);
  });
  test("touch targets follow the platform minimum", () => {
    expect(makeTheme("light", os).minTarget).toBe(os === "ios" ? 44 : 48);
  });
});
