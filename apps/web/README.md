# Frontend app

The React/Vite frontend is intentionally initialized as a separate Phase 1 task so the selected Node/package-manager versions can be checked on the developer PC before scaffolding.

From the repository root in PowerShell, initialize it with:

```powershell
npm create vite@latest apps/web -- --template react-ts
cd apps/web
npm install
npm run dev
```

Then add the agreed UI stack in a separate, reviewed task: Tailwind CSS, React Router, TanStack Query, React Hook Form and Zod. Do not add all product screens before the API contracts are designed.
