import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: (globalThis as any).process?.env?.VITE_BASE || "/",
  plugins: [react()],
  server: {
    port: 5180,
    proxy: {
      "/api": "http://127.0.0.1:8800",
      "/ws": { target: "ws://127.0.0.1:8800", ws: true },
    },
  },
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 1400,
  },
});
