import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  timeout: 120_000,
  use: {
    headless: true,
  },
  webServer: {
    command: "node serve-fixture.mjs",
    port: 3456,
    reuseExistingServer: !process.env.CI,
    cwd: import.meta.dirname,
  },
});
