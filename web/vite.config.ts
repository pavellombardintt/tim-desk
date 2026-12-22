import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const nm = (pkg: string) => path.resolve(__dirname, "node_modules", pkg);

export default defineConfig({
  base: "/next/",
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      react: nm("react"),
      "react-dom": nm("react-dom"),
      "lucide-react": nm("lucide-react"),
      "@radix-ui/react-dialog": nm("@radix-ui/react-dialog"),
      "@radix-ui/react-dropdown-menu": nm("@radix-ui/react-dropdown-menu"),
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
