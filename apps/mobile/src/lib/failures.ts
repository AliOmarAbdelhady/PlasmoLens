/** The failure gallery: 13 misclassified TEST cells with their saved one-time results (never re-analysed, R7). */
import type { FailureManifest } from "@plasmolens/domain";
import { SITE_URL } from "./api";

export async function loadFailures(): Promise<FailureManifest> {
  const res = await fetch(`${SITE_URL}/failures/manifest.json`);
  if (!res.ok) throw new Error("failure gallery missing");
  return (await res.json()) as FailureManifest;
}

export const failureUrl = (file: string) =>
  `${SITE_URL}/failures/${file.split("/").map(encodeURIComponent).join("/")}`;
