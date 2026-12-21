# Web client
Run from the repository root with Node 26 and npm. Vite proxies /api to the host API on port 8000.

```powershell
npm.cmd --prefix apps/web ci
npm.cmd --prefix apps/web test
npm.cmd --prefix apps/web run build
npm.cmd --prefix apps/web run dev
```

Open http://127.0.0.1:5173. React renders the workspace, Tailwind provides styling and Lucide supplies icons. Node's test runner executes TypeScript directly.

## Browser checks
After seeding and stopping other dev servers, run from apps/web with Edge installed

```powershell
node --env-file=../../.env node_modules/@playwright/test/cli.js test --workers=1
```
Playwright starts both servers. Prettier formats client source.
