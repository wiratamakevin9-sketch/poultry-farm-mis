"""add biosecurity_activities and photo support for biosecurity

Revision ID: c3d4e5f6a703
Revises: b2c3d4e5f602
Create Date: 2026-12-10 01:25:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c3d4e5f6a703"
down_revision: Union[str, Sequence[str], None] = "b2c3d4e5f602"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "biosecurity_activities",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("house_id", sa.Uuid(), nullable=True),
        sa.Column(
            "activity_type",
            sa.Enum(
                "CLEANING",
                "DISINFECTION",
                "FOOTBATH_CHANGE",
                "PEST_CONTROL",
                "VISITOR_ENTRY",
                "VEHICLE_ENTRY",
                "DEAD_BIRD_DISPOSAL",
                "VACCINATION",
                "OTHER",
                name="biosecurity_type",
                native_enum=False,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("performed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("product_used", sa.String(length=150), server_default="", nullable=False),
        sa.Column("notes", sa.Text(), server_default="", nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["house_id"], ["chicken_houses.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_biosecurity_farm_id", "biosecurity_activities", ["farm_id"], unique=False)
    op.create_index(
        "ix_biosecurity_farm_time",
        "biosecurity_activities",
        ["farm_id", "performed_at"],
        unique=False,
    )

    # Extend photos table for optional BIOSECURITY photos (which may be whole-farm, house_id NULL).
    op.drop_constraint("photo_parent", "photos", type_="check")
    op.alter_column("photos", "house_id", nullable=True)
    op.add_column("photos", sa.Column("biosecurity_id", sa.Uuid(), nullable=True))
    op.create_index("ix_photos_biosecurity_id", "photos", ["biosecurity_id"], unique=False)
    op.create_check_constraint(
        "photo_parent",
        "photos",
        "(kind = 'TRAY' AND house_id IS NOT NULL AND record_date IS NOT NULL AND tray_category IS NOT NULL)"
        " OR (kind = 'HEALTH' AND house_id IS NOT NULL AND observation_id IS NOT NULL)"
        " OR (kind = 'BIOSECURITY' AND biosecurity_id IS NOT NULL)",
    )


def downgrade() -> None:
    op.drop_constraint("photo_parent", "photos", type_="check")
    op.execute(sa.text("DELETE FROM photos WHERE kind = 'BIOSECURITY'"))
    op.drop_index("ix_photos_biosecurity_id", table_name="photos")
    op.drop_column("photos", "biosecurity_id")
    op.alter_column("photos", "house_id", nullable=False)
    op.create_check_constraint(
        "photo_parent",
        "photos",
        "(kind = 'TRAY' AND record_date IS NOT NULL AND tray_category IS NOT NULL)"
        " OR (kind = 'HEALTH' AND observation_id IS NOT NULL)",
    )

    op.drop_index("ix_biosecurity_farm_time", table_name="biosecurity_activities")
    op.drop_index("ix_biosecurity_farm_id", table_name="biosecurity_activities")
    op.drop_table("biosecurity_activities")
