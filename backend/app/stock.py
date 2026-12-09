"""Egg and feed stock, computed from history per farm (ADR 0003)."""

import uuid
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    DailyRecord,
    EggDisposal,
    EggGrade,
    EggSale,
    FeedBatch,
    StockAdjustment,
    StockItem,
)
from app.withdrawal import is_withheld, withheld_days

GRADE_ITEMS = {
    EggGrade.GOOD: StockItem.EGG_GOOD,
    EggGrade.CRACKED: StockItem.EGG_CRACKED,
    EggGrade.DIRTY: StockItem.EGG_DIRTY,
    EggGrade.WITHHELD: StockItem.EGG_WITHHELD,
}
SELLABLE = (EggGrade.GOOD, EggGrade.CRACKED, EggGrade.DIRTY)


def egg_production(db: Session, farm_id: uuid.UUID) -> dict[EggGrade, int]:
    ranges = withheld_days(db, farm_id)
    totals: dict[EggGrade, int] = defaultdict(int)
    rows = db.execute(
        select(
            DailyRecord.house_id,
            DailyRecord.record_date,
            DailyRecord.eggs_good,
            DailyRecord.eggs_cracked,
            DailyRecord.eggs_dirty,
        ).where(DailyRecord.farm_id == farm_id, DailyRecord.deleted_at.is_(None))
    )
    for house_id, day, good, cracked, dirty in rows:
        if is_withheld(ranges, house_id, day):
            totals[EggGrade.WITHHELD] += good + cracked + dirty
        else:
            totals[EggGrade.GOOD] += good
            totals[EggGrade.CRACKED] += cracked
            totals[EggGrade.DIRTY] += dirty
    return totals


def sold_by_grade(db: Session, farm_id: uuid.UUID) -> dict[EggGrade, int]:
    rows = db.execute(
        select(EggSale.grade, func.sum(EggSale.quantity))
        .where(EggSale.farm_id == farm_id)
        .group_by(EggSale.grade)
    )
    return {grade: int(quantity) for grade, quantity in rows}


def eggs_out(db: Session, farm_id: uuid.UUID) -> dict[EggGrade, int]:
    """Eggs that left the stock: sales and disposals."""
    out: dict[EggGrade, int] = defaultdict(int)
    for grade, quantity in db.execute(
        select(EggDisposal.grade, func.sum(EggDisposal.quantity))
        .where(EggDisposal.farm_id == farm_id)
        .group_by(EggDisposal.grade)
    ):
        out[grade] += int(quantity)
    for grade, quantity in sold_by_grade(db, farm_id).items():
        out[grade] += quantity
    return out


def adjustments(db: Session, farm_id: uuid.UUID, item: StockItem) -> Decimal:
    total = db.scalar(
        select(func.coalesce(func.sum(StockAdjustment.delta), 0)).where(
            StockAdjustment.farm_id == farm_id, StockAdjustment.item == item
        )
    )
    return Decimal(total)


def egg_stock(db: Session, farm_id: uuid.UUID) -> dict[EggGrade, int]:
    produced = egg_production(db, farm_id)
    out = eggs_out(db, farm_id)
    return {
        grade: produced[grade] - out[grade] + int(adjustments(db, farm_id, GRADE_ITEMS[grade]))
        for grade in EggGrade
    }


# ---------- feed ----------

FEED_RATE_DAYS = 7  # the recent rate is the average of the last 7 days


def feed_stock_kg(db: Session, farm_id: uuid.UUID) -> Decimal:
    bought = db.scalar(
        select(func.coalesce(func.sum(FeedBatch.quantity_kg), 0)).where(
            FeedBatch.farm_id == farm_id
        )
    )
    used = db.scalar(
        select(func.coalesce(func.sum(DailyRecord.feed_kg), 0)).where(
            DailyRecord.farm_id == farm_id, DailyRecord.deleted_at.is_(None)
        )
    )
    return Decimal(bought) - Decimal(used) + adjustments(db, farm_id, StockItem.FEED)


def feed_batch_stocks(db: Session, farm_id: uuid.UUID) -> list[dict]:
    """Per-batch remaining feed in FIFO order (oldest received_date first).

    Records with feed_batch_id draw from that batch; records without feed_batch_id
    draw FIFO from the oldest batch with stock remaining.
    """
    batches = list(
        db.scalars(
            select(FeedBatch)
            .where(FeedBatch.farm_id == farm_id)
            .order_by(FeedBatch.received_date.asc(), FeedBatch.created_at.asc(), FeedBatch.id.asc())
        )
    )
    if not batches:
        return []

    direct_used: dict[uuid.UUID, Decimal] = defaultdict(Decimal)
    unassigned_used = Decimal(0)
    for batch_id, qty in db.execute(
        select(DailyRecord.feed_batch_id, func.sum(DailyRecord.feed_kg))
        .where(DailyRecord.farm_id == farm_id, DailyRecord.deleted_at.is_(None))
        .group_by(DailyRecord.feed_batch_id)
    ):
        if batch_id is None:
            unassigned_used += Decimal(qty)
        else:
            direct_used[batch_id] += Decimal(qty)

    batch_adj: dict[uuid.UUID, Decimal] = defaultdict(Decimal)
    for batch_id, delta in db.execute(
        select(StockAdjustment.feed_batch_id, func.sum(StockAdjustment.delta))
        .where(
            StockAdjustment.farm_id == farm_id,
            StockAdjustment.item == StockItem.FEED,
            StockAdjustment.feed_batch_id.is_not(None),
        )
        .group_by(StockAdjustment.feed_batch_id)
    ):
        batch_adj[batch_id] += Decimal(delta)

    results: list[dict] = []
    for b in batches:
        used = direct_used[b.id]
        adj = batch_adj[b.id]
        remaining = Decimal(b.quantity_kg) - used + adj
        if unassigned_used > 0 and remaining > 0:
            take = min(remaining, unassigned_used)
            remaining -= take
            used += take
            unassigned_used -= take
        results.append(
            {
                "batch": b,
                "used_kg": used.quantize(Decimal("0.01")),
                "remaining_kg": remaining.quantize(Decimal("0.01")),
            }
        )
    return results


def recent_feed_per_day(db: Session, farm_id: uuid.UUID, today: date) -> Decimal:
    first = today - timedelta(days=FEED_RATE_DAYS - 1)
    used = db.scalar(
        select(func.coalesce(func.sum(DailyRecord.feed_kg), 0)).where(
            DailyRecord.farm_id == farm_id,
            DailyRecord.deleted_at.is_(None),
            DailyRecord.record_date >= first,
            DailyRecord.record_date <= today,
        )
    )
    return Decimal(used) / FEED_RATE_DAYS
