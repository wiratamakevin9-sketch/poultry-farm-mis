"""add anomaly_models and alerts tables for UC7 and UC8

Revision ID: e5f6a7b8c905
Revises: d4e5f6a7b804
Create Date: 2026-12-10 01:45:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e5f6a7b8c905"
down_revision: Union[str, Sequence[str], None] = "d4e5f6a7b804"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "anomaly_models",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("version", sa.String(length=80), nullable=False),
        sa.Column("method", sa.String(length=50), server_default="robust_zscore_mad", nullable=False),
        sa.Column("model_json", sa.JSON(), nullable=False),
        sa.Column("metrics_json", sa.JSON(), nullable=False),
        sa.Column(
            "trained_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_anomaly_models_farm_id", "anomaly_models", ["farm_id"], unique=False)
    op.create_index(
        "ix_anomaly_models_farm_trained",
        "anomaly_models",
        ["farm_id", "trained_at"],
        unique=False,
    )

    op.create_table(
        "alerts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("house_id", sa.Uuid(), nullable=False),
        sa.Column("flock_id", sa.Uuid(), nullable=False),
        sa.Column("record_id", sa.Uuid(), nullable=False),
        sa.Column("record_date", sa.Date(), nullable=False),
        sa.Column("severity", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="NEW", nullable=False),
        sa.Column("summary", sa.Text(), server_default="", nullable=False),
        sa.Column("score", sa.Float(), server_default="0", nullable=False),
        sa.Column("changes_json", sa.JSON(), nullable=False),
        sa.Column("metrics_json", sa.JSON(), nullable=False),
        sa.Column(
            "model_version", sa.String(length=80), server_default="fallback-rules-v1", nullable=False
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["house_id"], ["chicken_houses.id"]),
        sa.ForeignKeyConstraint(["flock_id"], ["flocks.id"]),
        sa.ForeignKeyConstraint(["record_id"], ["daily_records.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("farm_id", "record_id", name="uq_alerts_farm_record"),
    )
    op.create_index("ix_alerts_farm_id", "alerts", ["farm_id"], unique=False)
    op.create_index("ix_alerts_record_id", "alerts", ["record_id"], unique=False)
    op.create_index("ix_alerts_farm_date", "alerts", ["farm_id", "record_date"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_alerts_farm_date", table_name="alerts")
    op.drop_index("ix_alerts_record_id", table_name="alerts")
    op.drop_index("ix_alerts_farm_id", table_name="alerts")
    op.drop_table("alerts")
    op.drop_index("ix_anomaly_models_farm_trained", table_name="anomaly_models")
    op.drop_index("ix_anomaly_models_farm_id", table_name="anomaly_models")
    op.drop_table("anomaly_models")
