import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/next/",
  plugins: [react()],
  resolve: {
    alias: {
      react: path.resolve(__dirname, "node_modules/react"),
      "react-dom": path.resolve(__dirname, "node_modules/react-dom"),
      "lucide-react": path.resolve(__dirname, "node_modules/lucide-react"),
      "@radix-ui/react-dialog": path.resolve(__dirname, "node_modules/@radix-ui/react-dialog"),
      "@radix-ui/react-dropdown-menu": path.resolve(
        __dirname,
        "node_modules/@radix-ui/react-dropdown-menu",
      ),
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
