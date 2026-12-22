"""Run the full suite on an ephemeral pgvector container, never on the workspace DB."""

import os
import secrets
import subprocess
import sys
import time
from pathlib import Path

from dotenv import dotenv_values


def verify():
    root = Path(__file__).resolve().parent
    os.chdir(root)
    env = {
        **os.environ,
        **{k: v for k, v in dotenv_values().items() if k.startswith("OLLAMA_") and v},
    }
    env.update(
        POSTGRES_PASSWORD=secrets.token_hex(24),
        DB_TESTS="1",
        LIVE_MODELS="1",
        ISOLATED_DB="1",
        DEMO_ADMIN_PASSWORD=secrets.token_hex(),
        DEMO_SALES_PASSWORD=secrets.token_hex(),
        APP_ENV="development",
        WHATSAPP_MODE="simulator",
        AUTOMATION_ENABLED="false",
    )

    if packs := dotenv_values().get("ESTATEPILOT_TESSDATA"):
        env.setdefault("ESTATEPILOT_TESSDATA", packs)

    if "--beat" in sys.argv:
        env["SUSTAINED_BEAT"] = "1"

    def output(*cmd):
        return subprocess.check_output(cmd, env=env, text=True).strip()

    def run(*cmd, cwd=root):
        subprocess.run(cmd, cwd=cwd, env=env, check=True)

    container = output(
        "docker",
        "run",
        "--rm",
        "-d",
        "-p",
        "127.0.0.1::5432",
        "-e",
        "POSTGRES_PASSWORD",
        "pgvector/pgvector:pg17",
    )
    broker = None
    try:
        broker = output("docker", "run", "--rm", "-d", "-p", "127.0.0.1::6379", "redis:7-alpine")
        redis_port = int(output("docker", "port", broker, "6379/tcp").split(":")[-1])
        env["REDIS_URL"] = f"redis://127.0.0.1:{redis_port}/0"
        port = int(output("docker", "port", container, "5432/tcp").split(":")[-1])
        env["DATABASE_URL"] = (
            f"postgresql+psycopg://postgres:{env['POSTGRES_PASSWORD']}@127.0.0.1:{port}/postgres"
        )
        for _ in range(45):
            if (
                subprocess.call(
                    [
                        "docker",
                        "exec",
                        container,
                        "pg_isready",
                        "-h",
                        "127.0.0.1",
                        "-U",
                        "postgres",
                    ],
                    stdout=subprocess.DEVNULL,
                )
                == 0
            ):
                break
            time.sleep(1)
        else:
            raise TimeoutError
        run(sys.executable, "-m", "alembic", "upgrade", "head")
        run(sys.executable, "-m", "alembic", "check")
        run(sys.executable, "-m", "estatepilot.seed")
        run(
            sys.executable,
            "-m",
            "pytest",
            "apps/api/tests",
            "experiments/test_phase13.py",
            "experiments/test_phase14.py",
            "-q",
            "--tb=short",
        )
        # Round-trip only synthetic fixtures in this disposable container.
        if "--restore" in sys.argv:
            pg = ("docker", "exec", container)
            run(*pg, "pg_dump", "-U", "postgres", "-Fc", "-f", "/tmp/fixture.dump", "postgres")
            run(*pg, "createdb", "-U", "postgres", "restore_check")
            run(
                *pg,
                "pg_restore",
                "--exit-on-error",
                "-U",
                "postgres",
                "-d",
                "restore_check",
                "/tmp/fixture.dump",
            )

            def snapshot(name):
                sql = """SELECT (SELECT version_num FROM alembic_version),
                    (SELECT count(*) FROM leads),(SELECT count(*) FROM followup_tasks),
                    (SELECT count(*) FROM messages),(SELECT count(*) FROM document_chunks),
                    (SELECT sum(vector_dims(embedding)) FROM document_chunks),
                    (SELECT count(*) FROM lead_assignments),
                    (SELECT count(*) FROM inventory_changes)"""
                return output(*pg, "psql", "-U", "postgres", "-d", name, "-Atc", sql)

            source = snapshot("postgres")
            if snapshot("restore_check") != source or not source:
                raise RuntimeError("Restore comparison failed")
            print("Validated disposable PostgreSQL backup and restore", source)

        if "--backend" in sys.argv:
            return
        # Browser checks have an independent login rate-limit window.
        env["REDIS_URL"] = f"redis://127.0.0.1:{redis_port}/1"
        web = root / "apps/web"
        run("node", "--test", "tests/health.test.mjs", cwd=web)
        run("npm.cmd" if os.name == "nt" else "npm", "run", "build", cwd=web)
        run(
            "node",
            "node_modules/@playwright/test/cli.js",
            "test",
            "--workers=1",
            "--reporter=list",
            cwd=web,
        )
    finally:
        run("docker", "stop", "-t", "2", container, *([broker] if broker else []))


if __name__ == "__main__":
    verify()
