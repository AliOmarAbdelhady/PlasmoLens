import { defineConfig } from "orval";

// Generated from the committed FastAPI contract. Re-run `pnpm generate` after
// `uv run python -m plasmolens_api.export_openapi`.
export default defineConfig({
  api: {
    input: "../../services/api/openapi.json",
    output: {
      mode: "single",
      target: "src/generated/api.ts",
      client: "react-query",
      httpClient: "fetch",
      override: {
        mutator: { path: "src/fetcher.ts", name: "apiFetch" },
        query: { useQuery: true, useMutation: true },
      },
    },
  },
  zod: {
    input: "../../services/api/openapi.json",
    output: { mode: "single", target: "src/generated/zod.ts", client: "zod" },
  },
});
