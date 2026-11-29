"""compatibility columns for the web builder contract

Revision ID: 002_api_compat
Revises: 001_initial
Create Date: 2026-11-29 01:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "002_api_compat"
down_revision: Union[str, None] = "001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("landing_pages") as batch_op:
        batch_op.add_column(sa.Column("headline", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("cta_text", sa.String(length=255), nullable=True))
        batch_op.add_column(sa.Column("image_url", sa.String(length=2000), nullable=True))

    with op.batch_alter_table("experiments") as batch_op:
        batch_op.add_column(sa.Column("started_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("experiments") as batch_op:
        batch_op.drop_column("finished_at")
        batch_op.drop_column("started_at")

    with op.batch_alter_table("landing_pages") as batch_op:
        batch_op.drop_column("image_url")
        batch_op.drop_column("cta_text")
        batch_op.drop_column("headline")
