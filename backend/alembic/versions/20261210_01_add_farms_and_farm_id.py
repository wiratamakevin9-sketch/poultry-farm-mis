"""add farms and farm_id to all farm data tables

Revision ID: a1b2c3d4e501
Revises: 37b12f43f8b0
Create Date: 2026-12-10 01:10:00.000000

"""

import uuid
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e501"
down_revision: Union[str, Sequence[str], None] = "37b12f43f8b0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

FARM_TABLES = (
    "users",
    "chicken_houses",
    "flocks",
    "daily_records",
    "sync_conflicts",
    "photos",
    "health_observations",
    "vaccination_schedules",
    "treatments",
    "egg_disposals",
    "stock_adjustments",
    "buyers",
    "egg_sales",
    "feed_purchases",
)


def upgrade() -> None:
    op.create_table(
        "farms",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("address", sa.Text(), server_default="", nullable=False),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("egg_weight_g", sa.Integer(), server_default="62", nullable=False),
        sa.Column("eggs_per_tray", sa.Integer(), server_default="30", nullable=False),
        sa.Column("feed_low_days", sa.Integer(), server_default="7", nullable=False),
        sa.Column(
            "timezone", sa.String(length=50), server_default="Asia/Makassar", nullable=False
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint("egg_weight_g > 0", name="farm_egg_weight_positive"),
        sa.CheckConstraint("eggs_per_tray > 0", name="farm_eggs_per_tray_positive"),
        sa.CheckConstraint("feed_low_days > 0", name="farm_feed_low_days_positive"),
        sa.PrimaryKeyConstraint("id"),
    )

    for table in FARM_TABLES:
        op.add_column(table, sa.Column("farm_id", sa.Uuid(), nullable=True))

    # Migrate any pre-existing single-farm data into one default farm.
    conn = op.get_bind()
    has_data = any(
        conn.scalar(sa.text(f"SELECT 1 FROM {table} LIMIT 1")) is not None
        for table in ("users", "chicken_houses", "buyers")
    )
    if has_data:
        default_farm_id = uuid.uuid4()
        conn.execute(
            sa.text(
                "INSERT INTO farms (id, name, address, egg_weight_g, eggs_per_tray, feed_low_days, timezone) "
                "VALUES (:id, :name, :address, 62, 30, 7, 'Asia/Makassar')"
            ),
            {
                "id": default_farm_id,
                "name": "Peternakan Beneng Bahagia",
                "address": "Getakan, Klungkung, Bali",
            },
        )
        for table in FARM_TABLES:
            conn.execute(
                sa.text(f"UPDATE {table} SET farm_id = :fid WHERE farm_id IS NULL"),
                {"fid": default_farm_id},
            )

    for table in FARM_TABLES:
        op.alter_column(table, "farm_id", nullable=False)
        op.create_foreign_key(f"fk_{table}_farm_id", table, "farms", ["farm_id"], ["id"])
        op.create_index(f"ix_{table}_farm_id", table, ["farm_id"], unique=False)

    # Global unique names become per-farm unique names.
    op.drop_constraint("chicken_houses_name_key", "chicken_houses", type_="unique")
    op.create_unique_constraint(
        "uq_chicken_houses_farm_name", "chicken_houses", ["farm_id", "name"]
    )
    op.drop_constraint("buyers_name_key", "buyers", type_="unique")
    op.create_unique_constraint("uq_buyers_farm_name", "buyers", ["farm_id", "name"])


def downgrade() -> None:
    op.drop_constraint("uq_buyers_farm_name", "buyers", type_="unique")
    op.create_unique_constraint("buyers_name_key", "buyers", ["name"])
    op.drop_constraint("uq_chicken_houses_farm_name", "chicken_houses", type_="unique")
    op.create_unique_constraint("chicken_houses_name_key", "chicken_houses", ["name"])

    for table in reversed(FARM_TABLES):
        op.drop_index(f"ix_{table}_farm_id", table_name=table)
        op.drop_constraint(f"fk_{table}_farm_id", table, type_="foreignkey")
        op.drop_column(table, "farm_id")

    op.drop_table("farms")
