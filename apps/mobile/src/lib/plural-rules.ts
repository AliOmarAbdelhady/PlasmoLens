/**
 * Hermes (React Native's engine) ships no `Intl.PluralRules`, so i18next silently uses the
 * `_other` form for every plural ("2 بقعة" instead of "بقعتين", "1 results"). This installs the
 * CLDR cardinal rules for the two app languages when the engine lacks them or gets Arabic wrong.
 * Rules: Unicode CLDR "Language Plural Rules" (en: one/other; ar: zero/one/two/few/many/other).
 */
type Category = "zero" | "one" | "two" | "few" | "many" | "other";

const CATEGORIES: Record<string, Category[]> = {
  en: ["one", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
};

export function cardinal(lang: string, n: number): Category {
  const integer = Number.isInteger(n);
  if (lang === "ar") {
    if (!integer) return "other";
    const n100 = Math.abs(n) % 100;
    if (n === 0) return "zero";
    if (n === 1) return "one";
    if (n === 2) return "two";
    if (n100 >= 3 && n100 <= 10) return "few";
    if (n100 >= 11 && n100 <= 99) return "many";
    return "other";
  }
  if (lang === "en") return integer && n === 1 ? "one" : "other";
  return "other";
}

class PluralRules {
  private readonly lang: string;
  private readonly type: "cardinal" | "ordinal";
  constructor(locale?: string | string[], options?: { type?: "cardinal" | "ordinal" }) {
    const first = (Array.isArray(locale) ? locale[0] : locale) ?? "en";
    this.lang = first.toLowerCase().split(/[-_]/)[0];
    this.type = options?.type ?? "cardinal";
  }
  select(n: number): Category {
    return this.type === "ordinal" ? "other" : cardinal(this.lang, n);
  }
  resolvedOptions() {
    return {
      locale: this.lang,
      type: this.type,
      pluralCategories: this.type === "ordinal" ? ["other"] : (CATEGORIES[this.lang] ?? ["other"]),
    };
  }
}

function nativeIsCorrect(): boolean {
  try {
    return typeof Intl.PluralRules === "function" && new Intl.PluralRules("ar").select(2) === "two";
  } catch {
    return false;
  }
}

/** Call once before i18next initialises. Leaves a correct native implementation alone. */
export function installPluralRules(): void {
  if (nativeIsCorrect()) return;
  (Intl as unknown as { PluralRules: unknown }).PluralRules = PluralRules;
}
