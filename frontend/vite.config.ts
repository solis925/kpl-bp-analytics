import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function apiBootstrapPlugin(): Plugin {
  const rawBase = (((globalThis as any).process?.env?.VITE_API_BASE as string) || "").trim().replace(/\/+$/, "");
  let preconnect = "";
  if (rawBase) {
    try {
      const origin = new URL(rawBase).origin;
      preconnect =
        `<link rel="preconnect" href="${origin}" crossorigin />\n` +
        `    <link rel="dns-prefetch" href="${origin}" />`;
    } catch {
      preconnect = "";
    }
  }
  return {
    name: "kpl-api-bootstrap",
    transformIndexHtml(html) {
      return html
        .replace("%API_PRECONNECT%", preconnect)
        .replace("%API_BASE_JSON%", JSON.stringify(rawBase));
    },
  };
}

export default defineConfig({
  base: (globalThis as any).process?.env?.VITE_BASE || "/",
  plugins: [react(), apiBootstrapPlugin()],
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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react-dom") || id.includes("node_modules/react/") || id.includes("node_modules/react-router")) {
            return "vendor-react";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "vendor-icons";
          }
          return undefined;
        },
      },
    },
  },
});
