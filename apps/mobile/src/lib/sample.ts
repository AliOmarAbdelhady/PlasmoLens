// One training example for the guided tools. No held-out samples or local image processing.
import { analyse } from "@plasmolens/api-client";
import type { HistoryEntry } from "@plasmolens/domain";
import { filePart } from "./api";
import { demoFile, loadDemoManifest } from "./demo";

export async function trainingExample(): Promise<HistoryEntry> {
  const demo = (await loadDemoManifest()).find((x) => x.label === "Parasitized");
  if (!demo) throw new Error("No training sample");
  const image = await demoFile(demo);
  const result = await analyse(filePart(image, demo.file));
  return {
    id: "example-" + demo.file,
    filename: demo.file,
    truth: demo.label,
    image,
    createdAt: new Date().toISOString(),
    result,
  };
}
