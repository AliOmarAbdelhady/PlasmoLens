/** The 20 training-split demo cells, served by the site next to the web app (never the test set). */
import type { DemoItem } from "@plasmolens/domain";
import { Directory, File, Paths } from "expo-file-system";
import { SITE_URL } from "./api";

export type { DemoItem };
const cache = new Directory(Paths.cache, "demo");

export async function loadDemoManifest(): Promise<DemoItem[]> {
  const res = await fetch(`${SITE_URL}/demo/manifest.json`);
  if (!res.ok) throw new Error("demo manifest missing");
  return ((await res.json()) as { items: DemoItem[] }).items;
}

export const demoUrl = (item: DemoItem) => `${SITE_URL}/demo/${encodeURIComponent(item.file)}`;

/** Download a demo cell byte-for-byte into the cache so it can be uploaded like a picked photo. */
export async function demoFile(item: DemoItem): Promise<string> {
  if (!cache.exists) cache.create({ intermediates: true, idempotent: true });
  const target = new File(cache, item.file);
  if (target.exists) return target.uri;
  const out = await File.downloadFileAsync(demoUrl(item), target);
  return out.uri;
}
