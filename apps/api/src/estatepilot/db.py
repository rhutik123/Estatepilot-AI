from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine
from sqlalchemy.orm import Session


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str
    app_env: str = "development"
    allowed_hosts: str = "localhost,127.0.0.1,testserver"

    def hosts(self) -> list[str]:
        return [h.strip() for h in self.allowed_hosts.split(",") if h.strip()] or [
            "localhost",
            "127.0.0.1",
        ]


@lru_cache
def engine():
    return create_engine(
        Settings().database_url,
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={"connect_timeout": 5},
    )


def database():
    with Session(engine()) as session:
        yield session
