"""add notebook_drafts and voice_notes tables for UC5 and UC6

Revision ID: d4e5f6a7b804
Revises: c3d4e5f6a703
Create Date: 2026-12-10 01:35:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d4e5f6a7b804"
down_revision: Union[str, Sequence[str], None] = "c3d4e5f6a703"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "notebook_drafts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("file_path", sa.String(length=255), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="EXTRACTED", nullable=False),
        sa.Column("drafts_json", sa.JSON(), nullable=False),
        sa.Column("error_message", sa.Text(), server_default="", nullable=False),
        sa.Column("taken_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_notebook_drafts_farm_id", "notebook_drafts", ["farm_id"], unique=False)

    op.create_table(
        "voice_notes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("house_id", sa.Uuid(), nullable=True),
        sa.Column("file_path", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=80), nullable=False),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="EXTRACTED", nullable=False),
        sa.Column("transcript", sa.Text(), server_default="", nullable=False),
        sa.Column("extracted_json", sa.JSON(), nullable=False),
        sa.Column("applied_target", sa.String(length=30), nullable=True),
        sa.Column("error_message", sa.Text(), server_default="", nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["house_id"], ["chicken_houses.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_voice_notes_farm_id", "voice_notes", ["farm_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_voice_notes_farm_id", table_name="voice_notes")
    op.drop_table("voice_notes")
    op.drop_index("ix_notebook_drafts_farm_id", table_name="notebook_drafts")
    op.drop_table("notebook_drafts")
