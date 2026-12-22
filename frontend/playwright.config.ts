import { defineConfig, devices } from "@playwright/test";

// The built page in a real browser, on top of the real backend with a seeded database (e2e/serve-backend.py).
// Run with `npm run test:e2e` (it builds first). PYTHON picks the interpreter that has backend/requirements.txt,
// CHROMIUM_PATH a Chromium that is already installed.
const python = process.env.PYTHON ?? "python";
const launchOptions = { executablePath: process.env.CHROMIUM_PATH };
const locale = { timezoneId: "Europe/Copenhagen", locale: "da-DK" };

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  // One backend and one database for all tests, and one of them writes.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // Reduced motion: axe measures the colours a view ends on, not a transition halfway.
  use: { baseURL: "http://localhost:4173", trace: "off", contextOptions: { reducedMotion: "reduce" } },
  webServer: [
    { command: `${python} e2e/serve-backend.py`, port: 8000, reuseExistingServer: false },
    { command: "npm run preview -- --port 4173 --strictPort", port: 4173, reuseExistingServer: false },
  ],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...locale, launchOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], ...locale, launchOptions } },
  ],
});
