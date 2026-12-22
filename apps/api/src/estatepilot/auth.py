from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated, Literal
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from estatepilot.db import Settings, database
from estatepilot.models import Audit, Lead, Login, User

router = APIRouter(prefix="/api/v1")
DB = Annotated[Session, Depends(database)]
hasher = PasswordHasher()
dummy = hasher.hash(token_urlsafe())


class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: SecretStr = Field(min_length=1, max_length=256)


class Profile(BaseModel):
    id: UUID
    username: str
    role: str


def digest(token: str):
    return sha256(token.encode()).hexdigest()


def current(request: Request, db: DB):
    user = db.scalar(
        select(User)
        .join(Login)
        .where(
            User.active,
            Login.digest == digest(request.cookies.get("session", "")),
            Login.expires_at > datetime.now(UTC),
        )
    )
    if not user:
        raise HTTPException(401, "Please sign in")
    db.info["actor_id"] = user.id
    return user


Actor = Annotated[User, Depends(current)]


def administrator(actor: Actor):
    if actor.role != "admin":
        raise HTTPException(403, "Administrator required")
    return actor


Admin = Annotated[User, Depends(administrator)]


@router.post("/login", response_model=Profile)
def login(data: Credentials, db: DB, response: Response):
    user = db.scalar(select(User).where(User.username == data.username, User.active))
    try:
        hasher.verify(user.password_hash if user else dummy, data.password.get_secret_value())
    except VerifyMismatchError:
        raise HTTPException(401, "Invalid username or password") from None
    if not user:
        raise HTTPException(401, "Invalid username or password")
    db.execute(delete(Login).where(Login.expires_at <= datetime.now(UTC)))
    db.add(Audit(actor_id=user.id, action="login", entity="users", record_id=user.id))
    token = token_urlsafe(32)
    db.add(
        Login(
            user_id=user.id, digest=digest(token), expires_at=datetime.now(UTC) + timedelta(hours=8)
        )
    )
    db.commit()
    response.set_cookie(
        "session",
        token,
        max_age=28800,
        httponly=True,
        samesite="strict",
        secure=Settings().app_env != "development",
    )
    return user


@router.get("/me", response_model=Profile)
def me(actor: Actor):
    return actor


@router.get("/users", response_model=list[Profile])
def users(db: DB, actor: Admin):
    return db.scalars(select(User).where(User.role == "salesperson", User.active)).all()


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DB):
    key = db.scalar(
        delete(Login)
        .where(Login.digest == digest(request.cookies.get("session", "")))
        .returning(Login.user_id)
    )
    if key:
        db.add(Audit(actor_id=key, action="logout", entity="users", record_id=key))
    db.commit()
    response.delete_cookie("session")


class SalesAccount(BaseModel):
    username: str = Field(pattern=r"^[a-z][a-z0-9_-]{2,39}$")
    password: SecretStr = Field(min_length=14, max_length=256)


@router.post("/users", response_model=Profile, status_code=201)
def add_salesperson(data: SalesAccount, db: DB, actor: Admin):
    from sqlalchemy.exc import IntegrityError

    account = User(
        username=data.username,
        password_hash=hasher.hash(data.password.get_secret_value()),
        role="salesperson",
    )
    db.add(account)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Username already taken") from None
    return account


@router.get("/audit")
def recent(db: DB, actor: Admin):
    return (
        db.execute(
            select(Audit.created_at, Audit.entity, Audit.action, Audit.record_id, User.username)
            .outerjoin(User)
            .order_by(Audit.created_at.desc())
            .limit(100)
        )
        .mappings()
        .all()
    )


@router.get("/audit/search")
def search_audit(
    db: DB,
    actor: Admin,
    entity: str = Query("", max_length=40),
    action: str = Query("", max_length=40),
    q: str = Query("", max_length=80),
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
):
    query = select(
        Audit.created_at, Audit.entity, Audit.action, Audit.record_id, User.username
    ).outerjoin(User)
    if entity:
        query = query.where(Audit.entity == entity)
    if action:
        query = query.where(Audit.action == action)
    if q:
        query = query.where(
            or_(
                User.username.icontains(q, autoescape=True),
                Audit.entity.icontains(q, autoescape=True),
                Audit.action.icontains(q, autoescape=True),
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = (
        db.execute(query.order_by(Audit.created_at.desc(), Audit.id).offset(offset).limit(limit))
        .mappings()
        .all()
    )
    return {"total": total or 0, "items": items}


@router.get("/accounts")
def accounts(db: DB, actor: Admin):
    return (
        db.execute(
            select(User.id, User.username, User.active)
            .where(User.role == "salesperson")
            .order_by(User.username)
        )
        .mappings()
        .all()
    )


@router.post("/accounts/{key}/{action}")
def access(key: UUID, action: Literal["enable", "disable"], db: DB, actor: Admin):
    account = db.get(User, key, with_for_update=True)
    if not account or account.role != "salesperson":
        raise HTTPException(404)
    if action == "disable":
        if db.scalar(select(Lead.id).where(Lead.owner_id == key, ~Lead.archived).limit(1)):
            raise HTTPException(409, "Reassign active leads first")
        db.execute(delete(Login).where(Login.user_id == key))
    account.active = action == "enable"
    db.commit()
    return {"active": account.active}
