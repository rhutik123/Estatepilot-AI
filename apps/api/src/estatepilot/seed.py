"""Insert an isolated demo once. Existing businesses are never modified."""

from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from pydantic import SecretStr
from sqlalchemy import select
from sqlalchemy.orm import Session

from estatepilot.db import Settings, engine
from estatepilot.models import Lead, Project, Unit, User


class DemoSettings(Settings):
    demo_admin_password: SecretStr
    demo_sales_password: SecretStr


def seed(db: Session, config: DemoSettings):
    if config.app_env != "development":
        raise ValueError("Development only")
    if any(db.scalar(select(model.id).limit(1)) for model in (User, Project, Lead)):
        return False
    passwords = [
        config.demo_admin_password.get_secret_value(),
        config.demo_sales_password.get_secret_value(),
    ]
    if min(map(len, passwords)) < 14 or passwords[0] == passwords[1]:
        raise ValueError("Configure two distinct demo passwords of at least 14 characters")
    for username, role, password in zip(["admin", "sales"], ["admin", "salesperson"], passwords):
        user = User(username=username, role=role, password_hash=PasswordHasher().hash(password))
        db.add(user)
    db.flush()
    now = datetime.now(UTC)
    for i, (name, location, kind, layout, area, price) in enumerate(
        [
            ("Maple Court", "North district", "residential", "2 BHK", 830, 8500000),
            ("Orchard Square", "Central district", "commercial", "Office", 560, 6200000),
            ("Lakeview Gardens", "West district", "residential", "3 BHK", 1280, 14200000),
        ]
    ):
        project = Project(
            name=name,
            location=location,
            amenities="Lift, parking",
            description="Synthetic demo project",
        )
        db.add(project)
        db.flush()
        for j, status in enumerate(["available", "available", "on_hold", "booked"]):
            db.add(
                Unit(
                    project_id=project.id,
                    building="A",
                    number=str(101 + j),
                    kind=kind,
                    configuration=layout,
                    area_sqft=area,
                    price_inr=price + j * 100000,
                    status=status,
                )
            )
        for j, stage in enumerate(
            ["new", "contacted", "qualified", "site_visit_scheduled", "negotiation", "won"]
        ):
            db.add(
                Lead(
                    name=f"Demo buyer {6 * i + j + 1:02}",
                    owner_id=user.id,
                    project_id=project.id,
                    stage=stage,
                    source=["Referral", "Website", "Walk-in"][j % 3],
                    budget_inr=price + 500000,
                    requirements=layout,
                    next_followup=None if stage == "won" else now + timedelta(days=j - 1),
                )
            )
    db.flush()
    return True


if __name__ == "__main__":
    with Session(engine()) as db, db.begin():
        print("Demo inserted" if seed(db, DemoSettings()) else "Skipped populated database")
