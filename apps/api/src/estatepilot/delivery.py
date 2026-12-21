from dataclasses import dataclass
from typing import Protocol

from sqlalchemy.orm import Session

from estatepilot.models import Task


@dataclass(frozen=True)
class Delivery:
    task: Task
    approved: bool
    consent: bool
    recipient: str = ""
    template: str = ""
    language: str = ""
    parameters: tuple[str, ...] = ()

    def validate(self):
        if not self.approved or not self.consent or self.task.channel != "whatsapp":
            raise ValueError("Delivery requires an approved WhatsApp step and consent")


class Provider(Protocol):
    def send(self, db: Session, request: Delivery) -> str: ...
