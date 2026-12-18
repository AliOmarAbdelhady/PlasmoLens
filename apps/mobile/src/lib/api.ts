/**
 * One origin, as on the web (DECISIONS 2026-12-11 gateway): `${SITE}/api/v1/...` for the API and
 * `${SITE}/demo/...` for the 20 training-split demo cells and `${SITE}/failures/...` for the failure gallery. Locally the Vite dev server proxies
 * /api to FastAPI; set EXPO_PUBLIC_SITE_URL to use it. By default the app uses the public Cloudflare site
 * (DECISIONS 2026-12-18). The app never processes images:
 * it uploads the picked file unchanged (RULES §3, §8).
 */
import { setApiBaseUrl } from "@plasmolens/api-client";
import { File } from "expo-file-system";

export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL ?? "https://plasmolens.pages.dev").replace(/\/$/, "");
setApiBaseUrl(SITE_URL);

/**
 * A multipart file part for Expo's WinterCG `fetch` (the global fetch in SDK 58). That fetch does
 * not accept React Native's legacy `{ uri, name, type }` parts: each part must be a Blob or expose
 * `bytes()`. We read the picked file's bytes unchanged (expo-file-system) and keep its original
 * name and MIME type, so the API receives exactly the file the user chose.
 */
export interface UploadPart { name: string; type: string; bytes(): Promise<Uint8Array> }

export function filePart(uri: string, name: string, type?: string | null): Blob {
  const ext = name.split(".").pop()?.toLowerCase();
  const mime = type || (ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg");
  const part: UploadPart = {
    name,
    type: mime,
    bytes: async () => new Uint8Array(await new File(uri).arrayBuffer()),
  };
  return part as unknown as Blob;
}
