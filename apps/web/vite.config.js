import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const proxyTarget = process.env.VITE_API_PROXY || "http://localhost:4000";

export default defineConfig({
  envDir: "../..",
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: ["@tanstack/react-table", "@tanstack/react-virtual"],
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": proxyTarget,
      "/socket.io": { target: proxyTarget, ws: true },
    },
  },
});
