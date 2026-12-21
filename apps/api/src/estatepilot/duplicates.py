"""Review only. No automatic lead merges."""

from uuid import UUID

from fastapi import APIRouter, HTTPException
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import aliased

from estatepilot.auth import DB, Admin
from estatepilot.models import DistinctPair, Lead

router = APIRouter(prefix="/api/v1/duplicates")
other = aliased(Lead)
fields = ("name", "phone", "email")


def candidates():
    checks = []
    for field in fields:
        left = func.lower(func.trim(getattr(Lead, field)))
        right = func.lower(func.trim(getattr(other, field)))
        checks.append((left != "") & (left == right))
    decided = exists().where(
        DistinctPair.first == Lead.id,
        DistinctPair.second == other.id,
        DistinctPair.updated_at >= Lead.updated_at,
        DistinctPair.updated_at >= other.updated_at,
    )
    return (
        select(Lead, other, *checks)
        .join(other, Lead.id < other.id)
        .where(~Lead.archived, ~other.archived, or_(*checks), ~decided)
    )


def summary(row):
    return {k: getattr(row, k) for k in ("id", "name", "source", "stage", "created_at", "owner_id")}


@router.get("")
def listing(db: DB, actor: Admin):
    return [
        {
            "pair": [summary(a), summary(b)],
            "matches": [f for f, v in zip(fields, flags, strict=True) if v],
        }
        for a, b, *flags in db.execute(candidates().order_by(Lead.id, other.id).limit(50))
    ]


@router.post("/{first}/{second}/distinct")
def distinct(first: UUID, second: UUID, db: DB, actor: Admin):
    locked = db.scalars(
        select(Lead).where(Lead.id.in_([first, second])).order_by(Lead.id).with_for_update()
    ).all()
    if len(locked) != 2 or not db.scalar(candidates().where(Lead.id == first, other.id == second)):
        raise HTTPException(409, "Candidate changed. Refresh the review.")
    row = db.scalar(
        select(DistinctPair).where(DistinctPair.first == first, DistinctPair.second == second)
    )
    if not row:
        row = DistinctPair(first=first, second=second)
    row.actor_id = actor.id
    row.updated_at = func.clock_timestamp()
    db.add(row)
    db.commit()
    return {"distinct": True}
