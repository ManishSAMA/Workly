// Vitest: unit tests for helpers, hooks and components (Folder Structure §10).
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } }, // .tsx tests without importing React
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"] },
});
