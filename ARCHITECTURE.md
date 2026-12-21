# Implementation map
See [design and trust boundaries](docs/ARCHITECTURE.md). The host FastAPI application in apps/api/src/estatepilot exposes liveness. Compose defines three loopback services. Business modules remain planned.
React and Tailwind run under Vite on loopback 5173. The /api proxy routes to FastAPI on 8000. Browser code has no service credentials.
