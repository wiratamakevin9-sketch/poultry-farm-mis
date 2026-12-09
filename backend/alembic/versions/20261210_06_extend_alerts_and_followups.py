"""extend alerts for UC9/UC10 ranked causes, outcomes, and alert_followups

Revision ID: f6a7b8c9d006
Revises: e5f6a7b8c905
Create Date: 2026-12-10 01:55:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "f6a7b8c9d006"
down_revision: Union[str, Sequence[str], None] = "e5f6a7b8c905"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "alerts",
        sa.Column("ranked_causes_json", sa.JSON(), server_default="[]", nullable=False),
    )
    op.add_column(
        "alerts",
        sa.Column("urgent_mortality", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column("alerts", sa.Column("forwarded_via", sa.String(length=20), nullable=True))
    op.add_column("alerts", sa.Column("vet_advice", sa.Text(), server_default="", nullable=False))
    op.add_column("alerts", sa.Column("outcome_code", sa.String(length=60), nullable=True))
    op.add_column("alerts", sa.Column("outcome_note", sa.Text(), server_default="", nullable=False))
    op.add_column("alerts", sa.Column("treatment_id", sa.Uuid(), nullable=True))
    op.add_column("alerts", sa.Column("seen_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("alerts", sa.Column("forwarded_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("alerts", sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(
        "fk_alerts_treatment_id", "alerts", "treatments", ["treatment_id"], ["id"]
    )

    op.create_table(
        "alert_followups",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("alert_id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("action", sa.Text(), nullable=False),
        sa.Column("actor_name", sa.String(length=100), nullable=False),
        sa.Column("performed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["alert_id"], ["alerts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_alert_followups_alert_id", "alert_followups", ["alert_id"], unique=False)
    op.create_index("ix_alert_followups_farm_id", "alert_followups", ["farm_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_alert_followups_farm_id", table_name="alert_followups")
    op.drop_index("ix_alert_followups_alert_id", table_name="alert_followups")
    op.drop_table("alert_followups")

    op.drop_constraint("fk_alerts_treatment_id", "alerts", type_="foreignkey")
    op.drop_column("alerts", "closed_at")
    op.drop_column("alerts", "forwarded_at")
    op.drop_column("alerts", "seen_at")
    op.drop_column("alerts", "treatment_id")
    op.drop_column("alerts", "outcome_note")
    op.drop_column("alerts", "outcome_code")
    op.drop_column("alerts", "vet_advice")
    op.drop_column("alerts", "forwarded_via")
    op.drop_column("alerts", "urgent_mortality")
    op.drop_column("alerts", "ranked_causes_json")
