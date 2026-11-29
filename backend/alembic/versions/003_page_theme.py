"""add saved visual theme to landing pages

Revision ID: 003_page_theme
Revises: 002_api_compat
Create Date: 2026-11-29 02:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "003_page_theme"
down_revision: Union[str, None] = "002_api_compat"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("landing_pages") as batch_op:
        batch_op.add_column(sa.Column("theme", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("landing_pages") as batch_op:
        batch_op.drop_column("theme")
