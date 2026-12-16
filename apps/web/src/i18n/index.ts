import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { ar, en } from "@plasmolens/i18n";

const KEY = "plasmolens.lang";
function initial(): "en" | "ar" {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "ar") return saved;
  } catch { /* ignore */ }
  return navigator.language.toLowerCase().startsWith("ar") ? "ar" : "en";
}

// Set <html lang dir> on every change: Arabic is a full RTL layout (logical CSS properties).
function setDocument(lng: string) {
  document.documentElement.lang = lng;
  document.documentElement.dir = i18n.dir(lng);
  try { localStorage.setItem(KEY, lng); } catch { /* ignore */ }
}
i18n.on("languageChanged", setDocument);

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: initial(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
});
setDocument(i18n.language);

export default i18n;
