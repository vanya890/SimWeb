import { defineConfig } from "vitest/config";
import path from "path";
import { fileURLToPath } from "url";

// Workaround for Vite on Windows: convert drive letter path to file:// URL format
// Vite's normalizeId incorrectly parses "Z:/..." as a URL scheme
const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    css: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "src"),
    },
  },
  server: {
    fs: {
      allow: [rootDir],
    },
  },
});
