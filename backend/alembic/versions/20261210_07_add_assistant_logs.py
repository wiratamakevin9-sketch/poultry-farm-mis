"""add assistant_logs table for UC11 farm assistant evaluation and audit

Revision ID: a7b8c9d0e107
Revises: f6a7b8c9d006
Create Date: 2026-12-10 02:02:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a7b8c9d0e107"
down_revision: Union[str, Sequence[str], None] = "f6a7b8c9d006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "assistant_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("citations_json", sa.JSON(), nullable=False),
        sa.Column("answer", sa.Text(), nullable=False),
        sa.Column("latency_ms", sa.Integer(), server_default="0", nullable=False),
        sa.Column("model", sa.String(length=80), server_default="", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_assistant_logs_farm_id", "assistant_logs", ["farm_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_assistant_logs_farm_id", table_name="assistant_logs")
    op.drop_table("assistant_logs")
