"""add data_epoch column to farms for clean client cache reset during test-data operations

Revision ID: b8c9d0e1f208
Revises: a7b8c9d0e107
Create Date: 2026-12-10 10:30:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b8c9d0e1f208"
down_revision: Union[str, Sequence[str], None] = "a7b8c9d0e107"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "farms",
        sa.Column("data_epoch", sa.Integer(), server_default="0", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("farms", "data_epoch")
