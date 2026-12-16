/** Locale-aware number formatting (Arabic uses Western digits for lab numbers — see i18n). */
export function pct(x: number, lang: string, digits = 0): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-u-nu-latn" : "en", {
    style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(x);
}

export function num(x: number, lang: string, digits = 0): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-u-nu-latn" : "en", {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(x);
}

export function when(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en", {
    dateStyle: "medium", timeStyle: "short",
  }).format(new Date(iso));
}

/** Value of a feature for display: ratios as %, counts as integers, others to 3 s.f. */
export function featureValue(name: string, v: number | null | undefined, lang: string): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "–";
  if (/^hist_|ratio|fraction|share|frac/.test(name)) return pct(v, lang, v < 0.1 ? 1 : 0);
  if (/^n_|count|area$/.test(name) && Number.isInteger(v)) return num(v, lang);
  const abs = Math.abs(v);
  return num(v, lang, abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 3);
}

/**
 * Keep a Latin run (hash, feature or pipeline name) left-to-right inside an Arabic sentence.
 * U+2066 LEFT-TO-RIGHT ISOLATE … U+2069 POP DIRECTIONAL ISOLATE (Unicode Bidi Algorithm, UAX #9;
 * W3C "Inline markup and bidirectional text in HTML"). Without it "components: 2" shows as "2 :components".
 */
export function isolateLtr(s: string | null | undefined): string {
  return s ? `⁦${s}⁩` : "";
}

/** Version line values for `result.versionLine` / `model.versionLine`, each isolated LTR. */
export function versionParams(v: { model?: string | null; pipeline?: string | null; features?: string | null; sklearn?: string | null }) {
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, isolateLtr(x)]));
}
