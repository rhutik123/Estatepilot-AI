# Cloud Deployment & Recovery Runbook

EstatePilot AI uses a container topology that keeps PostgreSQL, Redis and Ollama strictly on an internal Docker network. Only the Nginx `web` reverse proxy binds a public port.

## 1. Prerequisites & Secrets

- Supply secrets through your host or cloud secret manager — never commit `.env`.
- Required variables for `docker-compose.prod.yml`:
  - `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_USER`
  - `SECRET_KEY` (long random value)
  - `ALLOWED_HOSTS` (comma-separated public hostnames, e.g. `crm.example.com`)
  - `OLLAMA_CHAT_MODEL` (e.g. `qwen2.5:0.5b` or `qwen2.5:1.5b`) and `OLLAMA_EMBEDDING_MODEL` (`all-minilm`)
  - Keep `WHATSAPP_MODE=simulator` and `AUTOMATION_ENABLED=false` until authorized for live messaging.
- Terminate TLS in front of the `web` container (e.g. load balancer, Caddy or Traefik). `APP_ENV=production` automatically sets `Secure` session cookies and `Strict-Transport-Security`.

## 2. Build, Migrate & Start

```bash
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d postgres redis ollama
docker compose -f docker-compose.prod.yml run --rm api alembic upgrade head
docker compose -f docker-compose.prod.yml exec ollama ollama pull qwen2.5:0.5b
docker compose -f docker-compose.prod.yml exec ollama ollama pull all-minilm
docker compose -f docker-compose.prod.yml up -d web api worker worker-documents beat
```

Run **exactly one** `beat` scheduler instance. Verify health:

```bash
curl -fsS http://127.0.0.1:${WEB_PORT:-8080}/api/v1/ready
```

## 3. Backup & Restore

- Backup (Linux/macOS): `./infra/backup.sh`
- Backup (Windows): `./infra/backup.ps1`
- Before any migration, take a backup and confirm `alembic current`.
- To restore into a clean database with dispatch disabled (`AUTOMATION_ENABLED=false`):
  1. Stop `api`, `worker`, `worker-documents`, and `beat`.
  2. Restore with `pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB" <dump-file>`.
  3. Run `alembic current` and verify row counts before starting workers.
  4. Keep `AUTOMATION_ENABLED=false` until queued tasks are reconciled.

## 4. Private Inference Sizing

Ollama is never exposed outside the `internal` network. Size CPU/GPU RAM according to the chosen model and concurrency target; run synthetic load tests before directing real sales traffic to it.
