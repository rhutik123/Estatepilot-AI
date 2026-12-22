import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import vue from "@vitejs/plugin-vue";
import tailwind from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), vue(), tailwind()],
  server: {
    host: "127.0.0.1",
    port: process.env.ISOLATED_DB === "1" ? 15173 : 5173,
    strictPort: true,
    proxy: {
      "/api":
        process.env.ISOLATED_DB === "1"
          ? "http://127.0.0.1:18000"
          : "http://127.0.0.1:8000",
    },
  },
});
