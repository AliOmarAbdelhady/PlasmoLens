import { en } from "@plasmolens/i18n";

/** Translation key that names a page in the browser tab. Studio tools use their own name. */
export function titleKey(pathname: string, tool?: string): string {
  const path = pathname.replace(/\/+$/, "");
  if (path === "") return "titles.home";
  if (/^\/result\/[^/]+$/.test(path)) return "titles.result";
  if (path === "/studio" && tool) return tool === "settings" ? "mobile.settings" : `lab.${tool}`;
  const page = path.slice(1);
  // These two have titles but live at "/" and "/result/:id", so "/home" and "/result" do not exist.
  if (page === "home" || page === "result") return "notFound.title";
  return Object.hasOwn(en.titles, page) ? `titles.${page}` : "notFound.title";
}
