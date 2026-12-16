/**
 * EN + AR from @plasmolens/i18n (shared with the website). Arabic is a full RTL layout: React
 * Native mirrors the whole app through I18nManager, which needs a reload to switch direction
 * (Expo localization guide, "Dynamically overriding RTL settings").
 */
import { ar, en } from "@plasmolens/i18n";
import { File, Paths } from "expo-file-system";
import * as Updates from "expo-updates";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { Alert, DevSettings, I18nManager } from "react-native";
import { installPluralRules } from "./plural-rules";

installPluralRules();

export type Lang = "en" | "ar";
const prefs = new File(Paths.document, "language.txt");

function initial(): Lang {
  try {
    if (prefs.exists) {
      const saved = prefs.textSync().trim();
      if (saved === "en" || saved === "ar") return saved;
    }
  } catch { /* ignore */ }
  const device = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
  return device.startsWith("ar") ? "ar" : "en";
}

const lang = initial();
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: lang,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Make the native layout direction match the language (applies after a reload). */
export function syncDirection(): boolean {
  const rtl = lang === "ar";
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
    return true;
  }
  return false;
}

/**
 * Restart the JS app so the new direction applies. `Updates.reloadAsync` is unavailable in some
 * builds (Expo Go, release builds without expo-updates configured); then the text switches now and
 * we ask the person to reopen the app for the direction to follow.
 */
async function reload(): Promise<boolean> {
  try {
    if (__DEV__) DevSettings.reload();
    else await Updates.reloadAsync();
    return true;
  } catch {
    return false;
  }
}

export async function setLanguage(next: Lang): Promise<void> {
  try { await prefs.write(next); } catch { /* ignore */ }
  I18nManager.allowRTL(next === "ar");
  I18nManager.forceRTL(next === "ar");
  if (await reload()) return;
  await i18n.changeLanguage(next);
  Alert.alert(i18n.t("mobile.restartTitle"), i18n.t("mobile.restartBody"));
}

// First launch in Arabic (or after a switch): flip the direction once, then reload.
if (syncDirection()) void reload();

export default i18n;
