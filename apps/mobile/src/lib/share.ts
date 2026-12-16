/**
 * Server-made files (PDF report, share card, batch exports) and the JSON export are written to the
 * cache folder and handed to the system share sheet with `expo-sharing` (React Native `Share`
 * ignores `url` on Android, so files could not be shared there).
 */
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

const TYPES: Record<string, { mimeType: string; UTI: string }> = {
  pdf: { mimeType: "application/pdf", UTI: "com.adobe.pdf" },
  png: { mimeType: "image/png", UTI: "public.png" },
  csv: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
  json: { mimeType: "application/json", UTI: "public.json" },
};

export function shareType(name: string): { mimeType: string; UTI: string } | undefined {
  return TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function saveAndShare(data: Blob | string, name: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  if (typeof data === "string") await file.write(data);
  else await file.write(base64ToBytes(await blobToBase64(data)));
  await Sharing.shareAsync(file.uri, { dialogTitle: name, ...shareType(name) });
}
