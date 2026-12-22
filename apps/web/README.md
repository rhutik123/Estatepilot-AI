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

## Phase 17 workspace

Leads opens after sign-in. The All leads, New, Qualified and Won shortcuts use totals for the signed-in user's accessible leads. Selecting one clears other list filters. The row count below the list reflects the current search and filters.

- Press Ctrl+K or Command+K, or use Find in workspace. Choose Leads, Projects or Units. Type a query, use the arrow keys and press Enter. Escape dismisses the dialog.
- Choose a lead's name for the activity timeline and scheduling. The phone opens call history and the pencil opens the editor. Project names open the brochure viewer.
- On phones, use the bottom navigation, Filters for additional options and Sort by for ordering. Salespeople have access to their assigned leads. The demo marker remains visible for both roles.

The production build uses the existing frontend packages, system fonts and local SVG artwork. No external image or font service is required. Run the repository's isolated verification command for browser tests that create or update demo records.

