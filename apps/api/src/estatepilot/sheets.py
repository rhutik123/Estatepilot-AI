"""Bounded, transactional admin transfers of synthetic data."""

import csv
import json
from hashlib import sha256
from io import BytesIO, StringIO
from typing import Literal
from uuid import UUID
from zipfile import ZipFile

from fastapi import APIRouter, Form, HTTPException, Response, UploadFile
from openpyxl import Workbook, load_workbook
from pydantic import ValidationError
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from estatepilot.auth import DB, Admin
from estatepilot.crm import LeadInput
from estatepilot.inventory import UnitForm
from estatepilot.models import ImportJob, Lead, Project, Unit, User

router = APIRouter(prefix="/api/v1/sheets")
type Kind = Literal["leads", "units"]
schemas = {"leads": LeadInput, "units": UnitForm}
models = {"leads": Lead, "units": Unit}
aliases = {"owner_id": "salesperson", "project_id": "project"}


def read(raw, name):
    if len(raw) > 2_000_000:
        raise ValueError
    if name.endswith(".xlsx"):
        with ZipFile(BytesIO(raw)) as archive:
            if sum(f.file_size for f in archive.infolist()) > 8_000_000:
                raise ValueError
        book = load_workbook(BytesIO(raw), read_only=True, keep_links=False)
        if len(book.worksheets) != 1:
            raise ValueError
        sheet = book.worksheets[0]
        sheet.reset_dimensions()
        source = sheet.iter_rows(values_only=True)
    elif name.endswith(".csv"):
        source = csv.reader(StringIO(raw.decode("utf-8-sig")), strict=True)
    else:
        raise ValueError
    rows = []
    for row in source:
        if len(rows) > 1000 or len(row) > 40:
            raise ValueError
        rows.append([str(v).strip() if v is not None else "" for v in row])
    if len(rows) < 2 or not all(rows[0]) or len(set(rows[0])) != len(rows[0]):
        raise ValueError
    return rows


def identity(row):
    if isinstance(row, (LeadInput, Lead)):
        return row.name.casefold()
    return row.project_id, row.building.casefold(), row.number.casefold()


def directory(db):
    return {
        "project_id": dict(db.execute(select(Project.name, Project.id)).all()),
        "owner_id": dict(
            db.execute(
                select(User.username, User.id).where(User.role == "salesperson", User.active)
            ).all()
        ),
    }


@router.post("/{kind}/import")
def receive(
    kind: Kind,
    db: DB,
    actor: Admin,
    file: UploadFile,
    mapping: str = Form("{}"),
    confirm: bool = Form(False),
):
    raw = file.file.read(2_000_001)
    try:
        headers, *rows = read(raw, (file.filename or "").lower())
        chosen = json.loads(mapping)
        if not isinstance(chosen, dict) or not all(isinstance(v, str) for v in chosen.values()):
            raise ValueError
    except Exception as exc:
        raise HTTPException(
            422,
            "Use a single sheet XLSX or UTF-8 CSV with unique headers, up to 2 MB and 1000 rows",
        ) from exc
    if confirm:
        db.execute(text("SELECT pg_advisory_xact_lock(517322)"))
    schema = schemas[kind]
    lookup = directory(db)
    fields = {k: aliases.get(k, k) for k in schema.model_fields}
    columns = {k: chosen.get(v, v) for k, v in fields.items()}
    seen = {identity(row) for row in db.scalars(select(models[kind]))}
    phones = (
        set(db.scalars(select(Lead.phone).where(Lead.phone != ""))) if kind == "leads" else set()
    )
    errors = []
    accepted = []
    for i, row in enumerate(rows, 2):
        if not any(row):
            continue
        cells = dict(zip(headers, row, strict=False))
        try:
            if len(row) > len(headers) or any(v.startswith("=") for v in row):
                raise ValueError("Unexpected columns or formula")
            data = {k: cells[col] for k, col in columns.items() if cells.get(col)}
            for key, values in lookup.items():
                if key in data:
                    if data[key] not in values:
                        raise ValueError("Unknown " + aliases[key])
                    data[key] = values[data[key]]
            obj = schema.model_validate(data)
            if kind == "leads" and not obj.owner_id:
                raise ValueError("Salesperson required")
            key = identity(obj)
            if key in seen:
                raise ValueError("Possible duplicate")
            if kind == "leads" and obj.phone:
                if obj.phone in phones:
                    raise ValueError("Possible duplicate phone")
                phones.add(obj.phone)
            seen.add(key)
            accepted.append(obj)
        except ValidationError as exc:
            errors.append(
                {
                    "row": i,
                    "reason": ", ".join(
                        str(e["loc"][0] if e["loc"] else "row") + ": " + e["msg"]
                        for e in exc.errors()
                    ),
                }
            )
        except ValueError as exc:
            errors.append({"row": i, "reason": str(exc)})
    if confirm and accepted and not errors:
        db.add_all(models[kind](**obj.model_dump()) for obj in accepted)
        db.add(
            ImportJob(
                filename=(file.filename or "")[:255],
                actor_id=actor.id,
                category=kind,
                accepted=len(accepted),
                checksum=sha256(raw).hexdigest(),
            )
        )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, "Data changed. Preview again.") from None
    return {
        "headers": headers,
        "fields": list(fields.values()),
        "accepted": len(accepted),
        "errors": errors,
        "saved": bool(confirm and accepted and not errors),
    }


def safe(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


@router.post("/{kind}/export")
def export(
    kind: Kind, ids: list[UUID], db: DB, actor: Admin, format: Literal["xlsx", "csv"] = "xlsx"
):
    if len(ids) > 10000:
        raise HTTPException(422, "Select up to 10000 rows")
    model = models[kind]
    fields = schemas[kind].model_fields
    lookup = {k: {v: n for n, v in pairs.items()} for k, pairs in directory(db).items()}
    rows = [[aliases.get(k, k) for k in fields] + ["demo_data"]]
    for obj in db.scalars(
        select(model).where(model.id.in_(ids), ~Lead.archived if kind == "leads" else True)
    ):
        values = []
        for k in fields:
            value = getattr(obj, k)
            if k in lookup:
                value = lookup[k].get(value)
            elif k == "next_followup" and value:
                value = value.isoformat()
            values.append(safe(value))
        rows.append([*values, "DEMO"])
    if format == "csv":
        stream = StringIO()
        csv.writer(stream).writerows(rows)
        return Response(stream.getvalue(), media_type="text/csv")
    book = Workbook()
    book.active.title = "Demo data"
    for row in rows:
        book.active.append(row)
    out = BytesIO()
    book.save(out)
    return Response(
        out.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
