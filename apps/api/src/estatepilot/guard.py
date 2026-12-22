import json
import logging
import time
from collections import deque
from functools import lru_cache
from uuid import uuid4

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from redis import Redis, RedisError
from sqlalchemy import event
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from estatepilot.automation import Schedule
from estatepilot.models import (
    AgentRun,
    Audit,
    DistinctPair,
    Document,
    Interaction,
    Lead,
    Message,
    Project,
    Review,
    Sequence,
    Task,
    Unit,
    User,
)


@event.listens_for(Session, "before_flush")
def record_changes(db, *_):
    for obj in [*db.new, *db.dirty]:
        if isinstance(
            obj,
            (
                User,
                Lead,
                Unit,
                Project,
                Interaction,
                Task,
                Sequence,
                Document,
                AgentRun,
                Message,
                DistinctPair,
                Review,
            ),
        ) and (obj in db.new or db.is_modified(obj)):
            if obj.id is None:
                obj.id = uuid4()
            db.add(
                Audit(
                    actor_id=db.info.get("actor_id"),
                    entity=obj.__tablename__,
                    record_id=obj.id,
                    action="insert" if obj in db.new else "update",
                )
            )


async def invalid(request: Request, exc: RequestValidationError):
    return JSONResponse({"detail": [{"loc": e["loc"], "msg": e["msg"]} for e in exc.errors()]}, 422)


limits = {"/api/v1/login": 30, "/api/v1/meta/webhook": 120}
windows = {path: deque() for path in limits}
scoped_windows: dict[str, deque] = {}


def _bucket(path: str, client_key: str | None) -> deque:
    if not client_key:
        return windows[path]
    return scoped_windows.setdefault(f"{path}:{client_key}", deque())


def allowed(path, now, client_key: str | None = None):
    if path not in limits:
        return True
    queue = _bucket(path, client_key)
    while queue and queue[0] <= now - 60:
        queue.popleft()
    if len(queue) >= limits[path]:
        return False
    queue.append(now)
    return True


def _client_key(request: Request) -> str:
    host = request.client.host if request.client else "unknown"
    return host[:64]


@lru_cache
def counter():
    return Redis.from_url(Schedule().redis_url, socket_timeout=1, socket_connect_timeout=1)


def shared_allowed(path, client, client_key: str | None = None):
    script = """
    local n=redis.call("INCR",KEYS[1])
    if n==1 then redis.call("EXPIRE",KEYS[1],60) end
    return n
    """
    bucket = f"estatepilot:limit:{path}:{client_key}" if client_key else "estatepilot:limit:" + path
    try:
        return client.eval(script, 1, bucket) <= limits[path]
    except RedisError:
        return allowed(path, time.monotonic(), client_key)


async def guard(request: Request, call_next):
    now = time.monotonic()
    key = uuid4().hex
    path = request.url.path.rstrip("/")
    size = request.headers.get("content-length", "0")
    client_key = _client_key(request) if path in limits else None
    if path in limits and not await run_in_threadpool(shared_allowed, path, counter(), client_key):
        response = JSONResponse({"detail": "Too many requests. Retry in one minute."}, 429)
    elif (
        not size.isdecimal()
        or len(size) > 9
        or int(size) > 5500000
        or request.headers.get("transfer-encoding")
    ):
        response = JSONResponse({"detail": "Use a bounded upload under 5 MB"}, 413)
    elif (
        path != "/api/v1/meta/webhook"
        and request.method not in {"GET", "HEAD", "OPTIONS"}
        and request.headers.get("x-estatepilot") != "1"
    ):
        response = JSONResponse({"detail": "Missing application header"}, 403)
    else:
        response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Request-ID"] = key
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; "
        "base-uri 'self'; form-action 'self'"
    )
    if Schedule().app_env != "development":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    route = request.scope.get("route")
    logging.getLogger("uvicorn.error").info(
        json.dumps(
            {
                "request_id": key,
                "route": getattr(route, "path", "unmatched"),
                "status": response.status_code,
                "elapsed_ms": int((time.monotonic() - now) * 1000),
            }
        )
    )
    return response
