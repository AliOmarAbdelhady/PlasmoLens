import { en } from "@plasmolens/i18n";

/** Translation key that names a page in the browser tab. Studio tools use their own name. */
export function titleKey(pathname: string, tool?: string): string {
  const path = pathname.replace(/\/+$/, "");
  if (path === "") return "titles.home";
  if (path.startsWith("/result/")) return "titles.result";
  if (path === "/studio" && tool) return tool === "settings" ? "mobile.settings" : `lab.${tool}`;
  const page = path.slice(1);
  return Object.hasOwn(en.titles, page) ? `titles.${page}` : "notFound.title";
}
