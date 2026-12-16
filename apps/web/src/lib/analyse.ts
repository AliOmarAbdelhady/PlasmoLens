import { analyse } from "@plasmolens/api-client";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { fileToDataUrl, history, newId } from "./history";

export interface AnalyseInput {
  file: Blob;
  filename: string;
  truth?: "Parasitized" | "Uninfected";
}

/** Upload one cell image to the API (the apps never process images), save it, open the result. */
export function useAnalyse() {
  const navigate = useNavigate();
  return useMutation({
    mutationKey: ["analyse"],
    mutationFn: async ({ file, filename, truth }: AnalyseInput) => {
      const [result, image] = await Promise.all([analyse(file), fileToDataUrl(file)]);
      const id = newId();
      history.add({ id, createdAt: new Date().toISOString(), filename, image, truth, result });
      return id;
    },
    onSuccess: (id) => navigate({ to: "/result/$id", params: { id } }),
  });
}

export type { DemoItem } from "@plasmolens/domain";
import type { DemoItem } from "@plasmolens/domain";

export async function loadDemoManifest(): Promise<DemoItem[]> {
  const res = await fetch("/demo/manifest.json");
  if (!res.ok) return [];
  return ((await res.json()) as { items: DemoItem[] }).items;
}

export async function loadDemoFile(item: DemoItem): Promise<Blob> {
  const res = await fetch(`/demo/${item.file}`);
  if (!res.ok) throw new Error("demo file missing");
  return res.blob();
}
