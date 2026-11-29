"""Safe, idempotent startup migration hook."""

from __future__ import annotations

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config

from app.core.config import settings

logger = logging.getLogger(__name__)
_BACKEND_DIR = Path(__file__).resolve().parents[2]


def run_startup_migrations() -> None:
    if not settings.run_db_migrations_on_startup:
        logger.info("Skipping startup Alembic upgrade (disabled by configuration)")
        return

    config = Config(str(_BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(_BACKEND_DIR / "alembic"))
    logger.info("Running Alembic upgrade head on startup")
    try:
        command.upgrade(config, "head")
    except Exception as exc:
        logger.exception("Startup Alembic upgrade failed")
        raise RuntimeError("Database migration failed; service cannot start") from exc
    logger.info("Alembic upgrade head completed")
