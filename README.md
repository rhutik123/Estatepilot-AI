![EstatePilot AI — real estate crm](project-banner.svg)

**From a buyer’s question to a reviewed follow-up.** EstatePilot AI helps a real estate team qualify leads, find the relevant page in a project brochure and review proposed CRM changes. Language models run locally through Ollama.

[Run locally](#run-locally) · [Architecture](ARCHITECTURE.md) · [Operator guide](GUIDE.md)

## Try a synthetic inquiry

> “I’m looking for a two-bedroom flat near the station. Does the brochure mention parking?”

| Stage | What the sales team can check |
| --- | --- |
| [Qualify the inquiry](apps/api/src/estatepilot/qualification.py) | Review the suggested requirements. Leave the budget open until the buyer provides one. |
| [Search the brochure](apps/api/src/estatepilot/retrieval.py) | Select the project and compare the retrieved excerpt against its page and document version. |
| [Review the next step](apps/web/src/Sales.tsx) | Check the proposal before approving a change. Keep follow-ups in simulator mode. |

The [PDF parser](apps/api/src/estatepilot/parse_pdf.py) handles document ingestion. Celery workers index brochures for project-specific search with PostgreSQL and pgvector. The [guide](GUIDE.md#multilingual-demo) covers multilingual examples and local model choices.

## Run locally

Use Docker Desktop with Linux containers, Python 3.12 and Node.js 26. From a fresh clone in PowerShell, prepare the local services and dependencies.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d postgres redis ollama
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.lock -e ".[dev]"
npm.cmd --prefix apps/web ci
```

Set a private `SECRET_KEY` and distinct `DEMO_ADMIN_PASSWORD` and `DEMO_SALES_PASSWORD` values of at least 14 characters in `.env`. Keep `WHATSAPP_MODE=simulator` and `AUTOMATION_ENABLED=false`. Use an isolated local demo database.

```powershell
python -m alembic upgrade head
python -m estatepilot.seed
python -m uvicorn estatepilot.main:app --no-access-log
```

In a second terminal, run `npm.cmd --prefix apps/web run dev` from the repository root. Open [the workspace](http://127.0.0.1:5173/) and sign in as `admin` or `sales`.

**Next steps** · Configure [local models](GUIDE.md#local-inquiry-review) and [document workers](GUIDE.md#simulator) before testing brochure search. See the [regression guide](GUIDE.md#full-local-regression) for verification commands.
