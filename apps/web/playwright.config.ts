import { defineConfig, devices } from "@playwright/test";

// End-to-end tests against the real API (uvicorn on :8000) and the demo training cells.
// Prerequisites: `uv run python ml/scripts/build_demo.py` and
// `uv run uvicorn plasmolens_api.main:app --port 8000` from the repository root.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    channel: process.env.PLAYWRIGHT_CHANNEL,
    // Guided tips start turned off; e2e/tips.spec.ts turns them back on.
    storageState: { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "plasmolens.tips", value: '{"off":true,"seen":[]}' }] }] },
  },
  webServer: { command: "pnpm exec vite build && pnpm exec vite preview --port 4173 --strictPort", port: 4173, reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "iphone", use: { ...devices["iPhone 15"], defaultBrowserType: "chromium" } },
  ],
});
