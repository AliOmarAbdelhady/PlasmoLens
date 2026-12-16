/** Upload one cell image (unchanged) to the API, save the result on the phone, open it. */
import { analyse } from "@plasmolens/api-client";
import type { Label } from "@plasmolens/domain";
import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { filePart } from "./api";
import { hapticError, hapticResult } from "./haptics";
import { history, newId } from "./history";

export interface AnalyseInput { uri: string; filename: string; mimeType?: string | null; truth?: Label }

export function useAnalyse() {
  return useMutation({
    mutationKey: ["analyse"],
    mutationFn: async ({ uri, filename, mimeType, truth }: AnalyseInput) => {
      const result = await analyse(filePart(uri, filename, mimeType));
      const id = newId();
      await history.add({ id, createdAt: new Date().toISOString(), filename, truth, result, sourceUri: uri });
      hapticResult(result.borderline || !result.reliable);
      return id;
    },
    onSuccess: (id) => router.push({ pathname: "/result/[id]", params: { id } }),
    onError: hapticError,
  });
}
