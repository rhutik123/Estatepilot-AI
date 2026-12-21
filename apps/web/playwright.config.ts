const isolated = process.env.ISOLATED_DB === "1";
const webPort = isolated ? 15173 : 5173;
const apiPort = isolated ? 18000 : 8000;
import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 45000,
  testMatch: "**/*.spec.ts",
  use: {
    actionTimeout: 6000,
    channel: "msedge",
    baseURL: "http://127.0.0.1:" + webPort,
  },
  webServer: [
    {
      command:
        "..\\..\\.venv\\Scripts\\python.exe -m uvicorn estatepilot.main:app --app-dir ../api/src --no-access-log --port " +
        apiPort,
      url: "http://127.0.0.1:" + apiPort + "/api/v1/health",
      env: { DATABASE_URL: process.env.DATABASE_URL! },
    },
    {
      command: isolated
        ? "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 15173 --strictPort"
        : "npm.cmd run dev",
      url: "http://127.0.0.1:" + webPort,
    },
  ],
});
