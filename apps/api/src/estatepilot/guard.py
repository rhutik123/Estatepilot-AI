import json
import logging
import time
from collections import deque
from uuid import uuid4

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import event
from sqlalchemy.orm import Session

from estatepilot.models import (
    AgentRun,
    Audit,
    Document,
    Interaction,
    Lead,
    Message,
    Project,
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
            (User, Lead, Unit, Project, Interaction, Task, Sequence, Document, AgentRun, Message),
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


def allowed(path, now):
    if path not in windows:
        return True
    queue = windows[path]
    while queue and queue[0] <= now - 60:
        queue.popleft()
    if len(queue) >= limits[path]:
        return False
    queue.append(now)
    return True


async def guard(request: Request, call_next):
    now = time.monotonic()
    key = uuid4().hex
    path = request.url.path.rstrip("/")
    size = request.headers.get("content-length", "0")
    if not allowed(path, now):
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
