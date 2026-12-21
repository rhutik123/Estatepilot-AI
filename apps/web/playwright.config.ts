import {defineConfig} from '@playwright/test'
export default defineConfig({
 testMatch:"**/*.spec.ts",
 use:{channel:"msedge",baseURL:"http://127.0.0.1:5173"},
 webServer:[
 {command:"..\\..\\.venv\\Scripts\\python.exe -m uvicorn estatepilot.main:app --app-dir ../api/src",url:"http://127.0.0.1:8000/api/v1/health",env:{DATABASE_URL:process.env.DATABASE_URL!}},
 {command:"npm.cmd run dev",url:"http://127.0.0.1:5173"}
 ]
})
