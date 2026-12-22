import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// In production nginx sends /api to the backend. `vite` and `vite preview` do the same with a backend on port 8000.
const proxy = { "/api": "http://127.0.0.1:8000" };

// The preview, which the browser tests use, has the same content security policy as production.
const csp = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL("./nginx.conf", import.meta.url), "utf8"))?.[1];
if (!csp) throw new Error("No Content-Security-Policy found in nginx.conf");

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy, headers: { "Content-Security-Policy": csp } },
  // e2e/ is Playwright's (npm run test:e2e).
  test: { include: ["src/**/*.test.{ts,tsx}"] },
});
