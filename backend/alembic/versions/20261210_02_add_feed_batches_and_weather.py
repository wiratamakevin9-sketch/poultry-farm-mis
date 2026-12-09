"""add feed_batches, daily_weather, and feed_batch_id links

Revision ID: b2c3d4e5f602
Revises: a1b2c3d4e501
Create Date: 2026-12-10 01:20:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b2c3d4e5f602"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e501"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "feed_batches",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("feed_type", sa.String(length=100), server_default="Pakan layer", nullable=False),
        sa.Column("supplier", sa.String(length=100), server_default="", nullable=False),
        sa.Column("batch_code", sa.String(length=100), server_default="", nullable=False),
        sa.Column("received_date", sa.Date(), nullable=False),
        sa.Column("quantity_kg", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("price_total", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("expiry_date", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), server_default="", nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint("quantity_kg > 0", name="feed_batch_quantity_positive"),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_feed_batches_farm_id", "feed_batches", ["farm_id"], unique=False)
    op.create_index(
        "ix_feed_batches_farm_date", "feed_batches", ["farm_id", "received_date"], unique=False
    )

    # Migrate existing feed_purchases rows into feed_batches.
    op.execute(
        sa.text(
            "INSERT INTO feed_batches (id, farm_id, feed_type, supplier, batch_code, received_date, "
            "quantity_kg, price_total, expiry_date, notes, created_by, created_at) "
            "SELECT id, farm_id, 'Pakan layer', supplier, '', purchase_date, quantity_kg, "
            "price_total, NULL, notes, created_by, created_at FROM feed_purchases"
        )
    )

    op.add_column("daily_records", sa.Column("feed_batch_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_daily_records_feed_batch_id",
        "daily_records",
        "feed_batches",
        ["feed_batch_id"],
        ["id"],
    )

    op.add_column("stock_adjustments", sa.Column("feed_batch_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_stock_adjustments_feed_batch_id",
        "stock_adjustments",
        "feed_batches",
        ["feed_batch_id"],
        ["id"],
    )

    op.create_table(
        "daily_weather",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("farm_id", sa.Uuid(), nullable=False),
        sa.Column("weather_date", sa.Date(), nullable=False),
        sa.Column("temp_max_c", sa.Float(), nullable=True),
        sa.Column("temp_min_c", sa.Float(), nullable=True),
        sa.Column("humidity_pct", sa.Float(), nullable=True),
        sa.Column("rain_mm", sa.Float(), nullable=True),
        sa.Column(
            "fetched_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["farm_id"], ["farms.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("farm_id", "weather_date", name="uq_daily_weather_farm_date"),
    )
    op.create_index("ix_daily_weather_farm_id", "daily_weather", ["farm_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_daily_weather_farm_id", table_name="daily_weather")
    op.drop_table("daily_weather")

    op.drop_constraint("fk_stock_adjustments_feed_batch_id", "stock_adjustments", type_="foreignkey")
    op.drop_column("stock_adjustments", "feed_batch_id")

    op.drop_constraint("fk_daily_records_feed_batch_id", "daily_records", type_="foreignkey")
    op.drop_column("daily_records", "feed_batch_id")

    op.drop_index("ix_feed_batches_farm_date", table_name="feed_batches")
    op.drop_index("ix_feed_batches_farm_id", table_name="feed_batches")
    op.drop_table("feed_batches")
