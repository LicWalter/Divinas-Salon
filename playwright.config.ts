import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  timeout: 60000,
  use: {
    locale: "es-CO",
    baseURL: "http://127.0.0.1:3017",
    viewport: { width: 360, height: 800 },
  },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:3017",
    reuseExistingServer: true,
    timeout: 120000,
  },
});
