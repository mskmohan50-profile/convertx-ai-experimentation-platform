"""initial schema

Revision ID: 001_initial
Revises: 
Create Date: 2026-11-29 00:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=255), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "visitors",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("visitor_key", sa.String(length=255), nullable=False),
        sa.Column("first_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_agent", sa.String(length=512), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_visitors_visitor_key", "visitors", ["visitor_key"], unique=True)

    op.create_table(
        "workspaces",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_workspaces_owner_id", "workspaces", ["owner_id"], unique=False)

    op.create_table(
        "activity_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("workspace_id", sa.Uuid(), nullable=True),
        sa.Column("action", sa.String(length=255), nullable=False),
        sa.Column("entity_type", sa.String(length=100), nullable=True),
        sa.Column("entity_id", sa.String(length=100), nullable=True),
        sa.Column("details", sa.JSON(), nullable=True),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_activity_logs_user_id", "activity_logs", ["user_id"], unique=False)
    op.create_index("ix_activity_logs_workspace_id", "activity_logs", ["workspace_id"], unique=False)
    op.create_index("ix_activity_logs_entity_id", "activity_logs", ["entity_id"], unique=False)
    op.create_index("ix_activity_logs_created_at", "activity_logs", ["created_at"], unique=False)

    op.create_table(
        "landing_pages",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("slug", sa.String(length=255), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=50), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_landing_pages_workspace_id", "landing_pages", ["workspace_id"], unique=False)
    op.create_index("ix_landing_pages_slug", "landing_pages", ["slug"], unique=True)

    op.create_table(
        "page_variants",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("landing_page_id", sa.Uuid(), nullable=False),
        sa.Column("variant_key", sa.String(length=100), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("headline", sa.String(length=500), nullable=True),
        sa.Column("subheadline", sa.Text(), nullable=True),
        sa.Column("cta_text", sa.String(length=255), nullable=True),
        sa.Column("content", sa.JSON(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("is_current", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["landing_page_id"], ["landing_pages.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_page_variants_landing_page_id", "page_variants", ["landing_page_id"], unique=False)
    op.create_index("ix_page_variants_variant_key", "page_variants", ["variant_key"], unique=False)

    op.create_table(
        "experiments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("landing_page_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("hypothesis", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=50), nullable=False),
        sa.Column("flag_name", sa.String(length=255), nullable=True),
        sa.Column("flagsmith_feature_id", sa.Integer(), nullable=True),
        sa.Column("flagsmith_experiment_id", sa.Integer(), nullable=True),
        sa.Column("flagsmith_metric_id", sa.Integer(), nullable=True),
        sa.Column("metric_event_name", sa.String(length=255), nullable=False),
        sa.Column("variant_keys", sa.JSON(), nullable=True),
        sa.Column("flagsmith_variant_option_ids", sa.JSON(), nullable=True),
        sa.Column("config", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["landing_page_id"], ["landing_pages.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_experiments_landing_page_id", "experiments", ["landing_page_id"], unique=False)
    op.create_index("ix_experiments_status", "experiments", ["status"], unique=False)
    op.create_index("ix_experiments_flag_name", "experiments", ["flag_name"], unique=False)
    op.create_index("ix_experiments_flagsmith_experiment_id", "experiments", ["flagsmith_experiment_id"], unique=False)

    op.create_table(
        "experiment_results",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("experiment_id", sa.Uuid(), nullable=False),
        sa.Column("source", sa.String(length=50), nullable=False),
        sa.Column("mode", sa.String(length=20), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=True),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["experiment_id"], ["experiments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_experiment_results_experiment_id", "experiment_results", ["experiment_id"], unique=False)
    op.create_index("ix_experiment_results_fetched_at", "experiment_results", ["fetched_at"], unique=False)

    op.create_table(
        "experiment_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("experiment_id", sa.Uuid(), nullable=False),
        sa.Column("visitor_id", sa.Uuid(), nullable=False),
        sa.Column("event_name", sa.String(length=255), nullable=False),
        sa.Column("variant_key", sa.String(length=100), nullable=True),
        sa.Column("idempotency_key", sa.String(length=255), nullable=False),
        sa.Column("is_simulated", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("event_timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["experiment_id"], ["experiments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["visitor_id"], ["visitors.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("idempotency_key", name="uq_experiment_events_idempotency_key"),
    )
    op.create_index("ix_experiment_events_experiment_id", "experiment_events", ["experiment_id"], unique=False)
    op.create_index("ix_experiment_events_visitor_id", "experiment_events", ["visitor_id"], unique=False)
    op.create_index("ix_experiment_events_event_name", "experiment_events", ["event_name"], unique=False)
    op.create_index("ix_experiment_events_is_simulated", "experiment_events", ["is_simulated"], unique=False)
    op.create_index("ix_experiment_events_experiment_id_visitor_id", "experiment_events", ["experiment_id", "visitor_id"], unique=False)
    op.create_index("ix_experiment_events_event_timestamp", "experiment_events", ["event_timestamp"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_experiment_events_event_timestamp", table_name="experiment_events")
    op.drop_index("ix_experiment_events_experiment_id_visitor_id", table_name="experiment_events")
    op.drop_index("ix_experiment_events_is_simulated", table_name="experiment_events")
    op.drop_index("ix_experiment_events_event_name", table_name="experiment_events")
    op.drop_index("ix_experiment_events_visitor_id", table_name="experiment_events")
    op.drop_index("ix_experiment_events_experiment_id", table_name="experiment_events")
    op.drop_table("experiment_events")

    op.drop_index("ix_experiment_results_fetched_at", table_name="experiment_results")
    op.drop_index("ix_experiment_results_experiment_id", table_name="experiment_results")
    op.drop_table("experiment_results")

    op.drop_index("ix_experiments_flagsmith_experiment_id", table_name="experiments")
    op.drop_index("ix_experiments_flag_name", table_name="experiments")
    op.drop_index("ix_experiments_status", table_name="experiments")
    op.drop_index("ix_experiments_landing_page_id", table_name="experiments")
    op.drop_table("experiments")

    op.drop_index("ix_page_variants_variant_key", table_name="page_variants")
    op.drop_index("ix_page_variants_landing_page_id", table_name="page_variants")
    op.drop_table("page_variants")

    op.drop_index("ix_landing_pages_slug", table_name="landing_pages")
    op.drop_index("ix_landing_pages_workspace_id", table_name="landing_pages")
    op.drop_table("landing_pages")

    op.drop_index("ix_activity_logs_created_at", table_name="activity_logs")
    op.drop_index("ix_activity_logs_entity_id", table_name="activity_logs")
    op.drop_index("ix_activity_logs_workspace_id", table_name="activity_logs")
    op.drop_index("ix_activity_logs_user_id", table_name="activity_logs")
    op.drop_table("activity_logs")

    op.drop_index("ix_workspaces_owner_id", table_name="workspaces")
    op.drop_table("workspaces")

    op.drop_index("ix_visitors_visitor_key", table_name="visitors")
    op.drop_table("visitors")

    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
