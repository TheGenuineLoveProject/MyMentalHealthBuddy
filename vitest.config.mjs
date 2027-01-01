import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],

  test: {
    setupFiles: ["./tests/vitest.setup.mjs"],
    testTimeout: 30000,
    hookTimeout: 30000,
    teardownTimeout: 30000,
    sequence: { concurrent: false },
  },

  build: {
    outDir: "dist/client",
    emptyOutDir: true,
  },

  resolve: {
    alias: {
      react: "react",
      "react-dom": "react-dom",
      "@": resolve(__dirname, "client/src"),
      "@shared": resolve(__dirname, "shared"),
    },
  },
});
