import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["**/*.test.{ts,tsx}"],
    exclude: [
      "node_modules/**",
      ".next/**",
      "components/stageshow/**",
      "docs/**",
    ],
    setupFiles: ["./vitest.setup.ts"],
    environmentMatchGlobs: [["**/*.test.tsx", "jsdom"]],
  },
});
