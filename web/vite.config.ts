import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const DESK_ORIGIN = "http://127.0.0.1:8479";

const deskProxy = {
  target: DESK_ORIGIN,
  changeOrigin: false,
  configure: (proxy: { on: (event: string, cb: (proxyReq: { getHeader: (name: string) => unknown; setHeader: (name: string, value: string) => void }) => void) => void }) => {
    proxy.on("proxyReq", (proxyReq) => {
      if (proxyReq.getHeader("origin")) {
        proxyReq.setHeader("origin", DESK_ORIGIN);
      }
    });
  },
};

export default defineConfig({
  base: "/next/",
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": deskProxy,
      "/login": deskProxy,
      "/healthz": deskProxy,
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
