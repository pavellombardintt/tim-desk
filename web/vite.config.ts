import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const nodeModules = path.resolve(__dirname, "node_modules");

export default defineConfig({
  base: "/next/",
  plugins: [react()],
  resolve: {
    alias: {
      react: path.join(nodeModules, "react"),
      "react-dom": path.join(nodeModules, "react-dom"),
      "lucide-react": path.join(nodeModules, "lucide-react"),
      "@radix-ui/react-dialog": path.join(nodeModules, "@radix-ui/react-dialog"),
      "@radix-ui/react-dropdown-menu": path.join(nodeModules, "@radix-ui/react-dropdown-menu"),
    },
  },
  server: {
    port: 5173,
    fs: {
      allow: [".."],
    },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8479",
        changeOrigin: false,
      },
      "/login": {
        target: "http://127.0.0.1:8479",
        changeOrigin: false,
      },
      "/healthz": {
        target: "http://127.0.0.1:8479",
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: {
      modules: {
        classNameStrategy: "non-scoped",
      },
    },
  },
});
