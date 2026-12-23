"""Multi-role RBAC, granular permissions, project scopes and password lifecycle."""

from typing import Literal
from uuid import UUID

from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import delete, select

from estatepilot.auth import DB, Actor, Admin, hasher
from estatepilot.models import (
    Audit,
    Project,
    User,
    UserPermission,
    UserProjectScope,
    UserRole,
)

router = APIRouter(prefix="/api/v1/rbac")

RoleName = Literal["admin", "sales", "accounts", "attendance"]
PermName = Literal["view", "create", "edit", "approve", "archive", "export"]


def get_roles(db, user: User) -> list[str]:
    rows = db.scalars(select(UserRole.role).where(UserRole.user_id == user.id)).all()
    if rows:
        return sorted(set(rows))
    return ["admin"] if user.role == "admin" else ["sales"]


def get_permissions(db, user: User) -> list[str]:
    if user.role == "admin":
        return ["view", "create", "edit", "approve", "archive", "export"]
    return sorted(
        set(db.scalars(select(UserPermission.permission).where(UserPermission.user_id == user.id)).all())
    )


def get_project_scope(db, user: User) -> set[UUID] | None:
    """Return None for unrestricted access (admin or no explicit scope assigned)."""
    if user.role == "admin" or "admin" in get_roles(db, user):
        return None
    ids = set(
        db.scalars(select(UserProjectScope.project_id).where(UserProjectScope.user_id == user.id)).all()
    )
    return ids if ids else None


def require_project_access(db, user: User, project_id: UUID) -> None:
    allowed = get_project_scope(db, user)
    if allowed is not None and project_id not in allowed:
        raise HTTPException(403, "Project access denied")


def _snapshot(db, user: User) -> dict:
    return {
        "roles": get_roles(db, user),
        "permissions": get_permissions(db, user),
        "project_ids": [
            str(pid)
            for pid in sorted(
                db.scalars(
                    select(UserProjectScope.project_id).where(UserProjectScope.user_id == user.id)
                ).all()
            )
        ],
        "must_change_password": user.must_change_password,
    }


@router.get("/me")
def my_access(db: DB, actor: Actor):
    scope = get_project_scope(db, actor)
    return {
        "id": actor.id,
        "username": actor.username,
        "role": actor.role,
        "roles": get_roles(db, actor),
        "permissions": get_permissions(db, actor),
        "project_ids": None if scope is None else [str(pid) for pid in sorted(scope)],
        "must_change_password": actor.must_change_password,
    }


class ChangePassword(BaseModel):
    current_password: SecretStr = Field(min_length=1, max_length=256)
    new_password: SecretStr = Field(min_length=14, max_length=256)


@router.post("/change-password")
def change_password(data: ChangePassword, db: DB, actor: Actor):
    try:
        hasher.verify(actor.password_hash, data.current_password.get_secret_value())
    except VerifyMismatchError:
        raise HTTPException(403, "Current password is incorrect") from None
    actor.password_hash = hasher.hash(data.new_password.get_secret_value())
    actor.must_change_password = False
    db.add(
        Audit(
            actor_id=actor.id,
            entity="users",
            action="password_changed",
            record_id=actor.id,
        )
    )
    db.commit()
    return {"ok": True}


@router.get("/users/{user_id}")
def get_user_access(user_id: UUID, db: DB, actor: Admin):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "User not found")
    return {"id": target.id, "username": target.username, **_snapshot(db, target)}


class AccessUpdate(BaseModel):
    roles: list[RoleName] = Field(min_length=1)
    permissions: list[PermName] = Field(default_factory=list)
    project_ids: list[UUID] = Field(default_factory=list)
    must_change_password: bool | None = None
    reason: str = Field(default="", max_length=300)


@router.put("/users/{user_id}")
def update_user_access(user_id: UUID, data: AccessUpdate, db: DB, actor: Admin):
    target = db.get(User, user_id, with_for_update=True)
    if not target:
        raise HTTPException(404, "User not found")
    if data.project_ids:
        existing = set(
            db.scalars(select(Project.id).where(Project.id.in_(data.project_ids))).all()
        )
        if existing != set(data.project_ids):
            raise HTTPException(422, "Unknown project ID in scope")

    before = _snapshot(db, target)
    db.execute(delete(UserRole).where(UserRole.user_id == target.id))
    db.execute(delete(UserPermission).where(UserPermission.user_id == target.id))
    db.execute(delete(UserProjectScope).where(UserProjectScope.user_id == target.id))

    for role in sorted(set(data.roles)):
        db.add(UserRole(user_id=target.id, role=role))
    for perm in sorted(set(data.permissions)):
        db.add(UserPermission(user_id=target.id, permission=perm))
    for pid in sorted(set(data.project_ids)):
        db.add(UserProjectScope(user_id=target.id, project_id=pid))
    if data.must_change_password is not None:
        target.must_change_password = data.must_change_password

    db.flush()
    after = _snapshot(db, target)
    db.add(
        Audit(
            actor_id=actor.id,
            entity="users",
            action="rbac_update",
            record_id=target.id,
            before_data=before,
            after_data=after,
            reason=data.reason.strip(),
        )
    )
    db.commit()
    return {"id": target.id, "username": target.username, **after}
