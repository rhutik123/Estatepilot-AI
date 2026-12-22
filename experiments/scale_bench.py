"""Synthetic scale benchmark on a disposable pgvector container.

Never touches the development database. Run from repository root:
    .\\.venv\\Scripts\\python.exe experiments/scale_bench.py
"""

import os
import secrets
import statistics
import subprocess
import sys
import time
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import insert, select
from sqlalchemy.orm import Session


def pct(values: list[float], p: float) -> float:
    s = sorted(values)
    idx = min(len(s) - 1, round((p / 100) * (len(s) - 1)))
    return round(s[idx] * 1000, 1)


def main() -> None:
    env = {**os.environ}
    pwd = secrets.token_hex(24)
    admin_pwd = secrets.token_hex(16)
    sales_pwd = secrets.token_hex(16)
    env.update(
        POSTGRES_PASSWORD=pwd,
        DEMO_ADMIN_PASSWORD=admin_pwd,
        DEMO_SALES_PASSWORD=sales_pwd,
        APP_ENV="development",
        WHATSAPP_MODE="simulator",
        AUTOMATION_ENABLED="false",
    )

    def out(*cmd: str) -> str:
        return subprocess.check_output(cmd, env=env, text=True).strip()

    pg = out(
        "docker", "run", "--rm", "-d", "-p", "127.0.0.1::5432",
        "-e", "POSTGRES_PASSWORD", "pgvector/pgvector:pg17",
    )
    rd = None
    try:
        rd = out("docker", "run", "--rm", "-d", "-p", "127.0.0.1::6379", "redis:7-alpine")
        pport = out("docker", "port", pg, "5432/tcp").split(":")[-1]
        rport = out("docker", "port", rd, "6379/tcp").split(":")[-1]
        env["DATABASE_URL"] = f"postgresql+psycopg://postgres:{pwd}@127.0.0.1:{pport}/postgres"
        env["REDIS_URL"] = f"redis://127.0.0.1:{rport}/0"
        os.environ.update(env)

        for _ in range(30):
            if subprocess.call(
                ["docker", "exec", pg, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"],
                stdout=subprocess.DEVNULL,
            ) == 0:
                break
            time.sleep(1)

        subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], env=env, check=True)
        subprocess.run([sys.executable, "-m", "estatepilot.seed"], env=env, check=True)

        from estatepilot.db import engine
        from estatepilot.main import app
        from estatepilot.models import Interaction, Lead, Project, Task, Unit, User

        stages = ["new", "contacted", "qualified", "site_visit_scheduled", "negotiation", "won", "lost", "nurture"]
        now = datetime.now(UTC)

        with Session(engine()) as db:
            owner_id = db.scalar(select(User.id).where(User.username == "sales"))
            proj_ids = db.scalars(select(Project.id)).all()

            lead_rows = [
                {
                    "id": uuid4(),
                    "name": f"Scale Lead {i:05d}",
                    "owner_id": owner_id,
                    "project_id": proj_ids[i % len(proj_ids)],
                    "stage": stages[i % len(stages)],
                    "source": ["Website", "Referral", "Walk-in", "Portal"][i % 4],
                    "budget_inr": 5_000_000 + (i % 20) * 500_000,
                    "requirements": f"{(i % 3) + 1}BHK synthetic requirement",
                    "created_at": now - timedelta(days=i % 360),
                    "updated_at": now - timedelta(days=i % 360),
                    "is_demo": True,
                }
                for i in range(5000)
            ]
            db.execute(insert(Lead), lead_rows)

            lead_ids = [r["id"] for r in lead_rows]
            task_rows = [
                {
                    "id": uuid4(),
                    "lead_id": lead_ids[i % len(lead_ids)],
                    "due": now + timedelta(days=(i % 60) - 30),
                    "channel": ["call", "visit", "reminder"][i % 3],
                    "body": f"Synthetic follow-up {i}",
                    "status": "pending" if i % 4 == 0 else "done",
                    "attempts": 0,
                    "dedupe": f"scale-task-{i}",
                }
                for i in range(10000)
            ]
            db.execute(insert(Task), task_rows)

            call_rows = [
                {
                    "id": uuid4(),
                    "lead_id": lead_ids[i % len(lead_ids)],
                    "actor_id": owner_id,
                    "outcome": ["connected", "no_answer", "interested"][i % 3],
                    "notes": f"Synthetic call {i}",
                    "created_at": now - timedelta(days=i % 180),
                }
                for i in range(5000)
            ]
            db.execute(insert(Interaction), call_rows)

            unit_rows = [
                {
                    "id": uuid4(),
                    "project_id": proj_ids[i % len(proj_ids)],
                    "building": f"S{i // 100}",
                    "number": f"{i:04d}",
                    "kind": "residential" if i % 5 else "commercial",
                    "configuration": "2BHK" if i % 2 else "3BHK",
                    "area_sqft": 900 + (i % 10) * 100,
                    "price_inr": 6_000_000 + (i % 15) * 400_000,
                    "status": "available" if i % 3 == 0 else "booked",
                    "is_demo": True,
                }
                for i in range(500)
            ]
            db.execute(insert(Unit), unit_rows)
            db.commit()

        client = TestClient(app, headers={"X-EstatePilot": "1"})
        assert client.post("/api/v1/login", json={"username": "admin", "password": admin_pwd}).status_code == 200

        day_start = now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
        day_end = (now.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)).isoformat()
        today = now.date().isoformat()
        month_ago = (now.date() - timedelta(days=29)).isoformat()
        year_ago = (now.date() - timedelta(days=364)).isoformat()

        cases = [
            ("browse_leads_page", lambda: client.post("/api/v1/work/browse/leads", json={"limit": 25, "offset": 0, "sort": "-created_at" if False else "-name"})),
            ("browse_leads_search", lambda: client.post("/api/v1/work/browse/leads", json={"q": "Scale Lead 025", "limit": 25, "offset": 0})),
            ("tasks_overdue", lambda: client.post("/api/v1/work/tasks", json={"start": day_start, "end": day_end, "period": "overdue", "limit": 25, "offset": 0})),
            ("overview_live", lambda: client.get("/api/v1/overview", params={"start": day_start, "end": day_end})),
            ("report_30d", lambda: client.post("/api/v1/reports/sales", json={"start": month_ago, "through": today, "zone": "Asia/Kolkata"})),
            ("report_365d", lambda: client.post("/api/v1/reports/sales", json={"start": year_ago, "through": today, "zone": "Asia/Kolkata"})),
            ("audit_search", lambda: client.get("/api/v1/audit/search", params={"limit": 25, "offset": 0})),
        ]

        print("Endpoint | p50 (ms) | p95 (ms) | mean (ms)")
        print("---|---:|---:|---:")
        for name, fn in cases:
            # warmup
            r = fn()
            assert r.status_code == 200, (name, r.status_code, r.text)
            times = []
            for _ in range(10):
                t0 = time.perf_counter()
                r = fn()
                times.append(time.perf_counter() - t0)
                assert r.status_code == 200, (name, r.status_code)
            print(f"{name} | {pct(times, 50)} | {pct(times, 95)} | {round(statistics.mean(times)*1000, 1)}")
    finally:
        subprocess.run(["docker", "stop", "-t", "2", pg, *([rd] if rd else [])], check=True)


if __name__ == "__main__":
    main()
