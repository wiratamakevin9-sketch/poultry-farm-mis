"""Egg and feed stock for the owner, scoped per farm (ADR 0003)."""

import uuid
from datetime import timedelta
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.config import settings
from app.deps import DbSession, OwnerUser
from app.farm_time import farm_today
from app.models import (
    EggDisposal,
    EggGrade,
    Farm,
    FeedBatch,
    StockAdjustment,
    StockItem,
    User,
)
from app.schemas import (
    EggCountIn,
    EggDisposalIn,
    EggStockLine,
    EggStockOut,
    FeedBatchIn,
    FeedBatchOut,
    FeedCountIn,
    FeedPurchaseIn,
    FeedStockOut,
    StockMovement,
)
from app.stock import (
    GRADE_ITEMS,
    SELLABLE,
    egg_stock,
    feed_batch_stocks,
    feed_stock_kg,
    recent_feed_per_day,
)

router = APIRouter(prefix="/api/stock", tags=["stock"])

GRADE_NAMES = {
    EggGrade.GOOD: "telur bagus",
    EggGrade.CRACKED: "telur retak",
    EggGrade.DIRTY: "telur kotor",
    EggGrade.WITHHELD: "telur ditahan",
}


def kg(eggs: int, egg_weight_g: int) -> float:
    return round(eggs * egg_weight_g / 1000, 1)


def _farm_settings(db: DbSession, owner: OwnerUser) -> tuple[int, int]:
    farm = db.get(Farm, owner.farm_id)
    if farm is None:
        return settings.egg_weight_g, settings.feed_low_days
    return farm.egg_weight_g, farm.feed_low_days


@router.get("/eggs")
def get_egg_stock(db: DbSession, owner: OwnerUser) -> EggStockOut:
    egg_weight_g, _ = _farm_settings(db, owner)
    stock = egg_stock(db, owner.farm_id)
    return EggStockOut(
        lines=[
            EggStockLine(
                grade=g, eggs=stock[g], kg=kg(stock[g], egg_weight_g), sellable=g in SELLABLE
            )
            for g in EggGrade
        ],
        egg_weight_g=egg_weight_g,
    )


@router.post("/eggs/disposals", status_code=status.HTTP_201_CREATED)
def dispose_eggs(body: EggDisposalIn, db: DbSession, owner: OwnerUser) -> EggStockOut:
    if body.disposal_date > farm_today():
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Tanggal tidak boleh di masa depan."
        )
    available = egg_stock(db, owner.farm_id)[body.grade]
    if body.quantity > available:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Stok {GRADE_NAMES[body.grade]} hanya {available} butir.",
        )
    db.add(
        EggDisposal(
            farm_id=owner.farm_id,
            disposal_date=body.disposal_date,
            grade=body.grade,
            quantity=body.quantity,
            reason=body.reason.strip(),
            created_by=owner.id,
        )
    )
    db.commit()
    return get_egg_stock(db, owner)


@router.post("/eggs/count", status_code=status.HTTP_201_CREATED)
def count_eggs(body: EggCountIn, db: DbSession, owner: OwnerUser) -> EggStockOut:
    """Record a physical count; the stock becomes exactly what was counted."""
    delta = body.counted - egg_stock(db, owner.farm_id)[body.grade]
    if delta != 0:
        db.add(
            StockAdjustment(
                farm_id=owner.farm_id,
                adjust_date=farm_today(),
                item=GRADE_ITEMS[body.grade],
                delta=Decimal(delta),
                counted=Decimal(body.counted),
                reason=body.reason.strip(),
                created_by=owner.id,
            )
        )
        db.commit()
    return get_egg_stock(db, owner)


@router.get("/movements")
def movements(db: DbSession, owner: OwnerUser, days: int = 30) -> list[StockMovement]:
    since = farm_today() - timedelta(days=days)
    names = {
        u.id: u.full_name for u in db.scalars(select(User).where(User.farm_id == owner.farm_id))
    }
    items = (
        [
            StockMovement(
                date=d.disposal_date,
                kind="DISPOSAL",
                item=GRADE_ITEMS[d.grade].value,
                quantity=Decimal(-d.quantity),
                note=d.reason,
                by=names.get(d.created_by, ""),
            )
            for d in db.scalars(
                select(EggDisposal).where(
                    EggDisposal.farm_id == owner.farm_id, EggDisposal.disposal_date >= since
                )
            )
        ]
        + [
            StockMovement(
                date=a.adjust_date,
                kind="COUNT",
                item=a.item.value,
                quantity=a.delta,
                note=a.reason,
                by=names.get(a.created_by, ""),
            )
            for a in db.scalars(
                select(StockAdjustment).where(
                    StockAdjustment.farm_id == owner.farm_id,
                    StockAdjustment.adjust_date >= since,
                )
            )
        ]
        + [
            StockMovement(
                date=b.received_date,
                kind="PURCHASE",
                item=StockItem.FEED.value,
                quantity=b.quantity_kg,
                note=" · ".join(x for x in (b.feed_type, b.batch_code, b.supplier, b.notes) if x),
                by=names.get(b.created_by, ""),
            )
            for b in db.scalars(
                select(FeedBatch).where(
                    FeedBatch.farm_id == owner.farm_id, FeedBatch.received_date >= since
                )
            )
        ]
    )
    return sorted(items, key=lambda m: m.date, reverse=True)


# ---------- feed ----------


@router.get("/feed")
def get_feed_stock(db: DbSession, owner: OwnerUser) -> FeedStockOut:
    _, feed_low_days = _farm_settings(db, owner)
    stock = feed_stock_kg(db, owner.farm_id)
    per_day = recent_feed_per_day(db, owner.farm_id, farm_today())
    days_left = round(float(stock / per_day), 1) if per_day > 0 else None
    return FeedStockOut(
        stock_kg=stock,
        per_day_kg=per_day.quantize(Decimal("0.1")),
        days_left=days_left,
        low=days_left is not None and days_left < feed_low_days,
    )


def batch_out(entry: dict) -> FeedBatchOut:
    b: FeedBatch = entry["batch"]
    return FeedBatchOut(
        id=b.id,
        feed_type=b.feed_type,
        supplier=b.supplier,
        batch_code=b.batch_code,
        received_date=b.received_date,
        quantity_kg=b.quantity_kg,
        used_kg=entry["used_kg"],
        remaining_kg=entry["remaining_kg"],
        price_total=b.price_total,
        expiry_date=b.expiry_date,
        notes=b.notes,
    )


@router.get("/feed/batches")
def list_feed_batches(db: DbSession, owner: OwnerUser) -> list[FeedBatchOut]:
    return [batch_out(entry) for entry in feed_batch_stocks(db, owner.farm_id)]


@router.post("/feed/batches", status_code=status.HTTP_201_CREATED)
def create_feed_batch(body: FeedBatchIn, db: DbSession, owner: OwnerUser) -> FeedBatchOut:
    if body.received_date > farm_today():
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Tanggal tidak boleh di masa depan."
        )
    batch = FeedBatch(
        farm_id=owner.farm_id,
        feed_type=body.feed_type.strip(),
        supplier=body.supplier.strip(),
        batch_code=body.batch_code.strip(),
        received_date=body.received_date,
        quantity_kg=body.quantity_kg,
        price_total=body.price_total,
        expiry_date=body.expiry_date,
        notes=body.notes.strip(),
        created_by=owner.id,
    )
    db.add(batch)
    db.commit()
    entry = next(e for e in feed_batch_stocks(db, owner.farm_id) if e["batch"].id == batch.id)
    return batch_out(entry)


@router.post("/feed/batches/{batch_id}/count", status_code=status.HTTP_201_CREATED)
def count_feed_batch(
    batch_id: uuid.UUID, body: FeedCountIn, db: DbSession, owner: OwnerUser
) -> FeedBatchOut:
    """Record a physical weighing for one specific feed batch."""
    stocks = feed_batch_stocks(db, owner.farm_id)
    entry = next((e for e in stocks if e["batch"].id == batch_id), None)
    if entry is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Batch pakan tidak ditemukan.")
    delta = body.counted_kg - entry["remaining_kg"]
    if delta != 0:
        db.add(
            StockAdjustment(
                farm_id=owner.farm_id,
                adjust_date=farm_today(),
                item=StockItem.FEED,
                feed_batch_id=batch_id,
                delta=delta,
                counted=body.counted_kg,
                reason=body.reason.strip(),
                created_by=owner.id,
            )
        )
        db.commit()
    updated = next(e for e in feed_batch_stocks(db, owner.farm_id) if e["batch"].id == batch_id)
    return batch_out(updated)


@router.post("/feed/purchases", status_code=status.HTTP_201_CREATED)
def buy_feed(body: FeedPurchaseIn, db: DbSession, owner: OwnerUser) -> FeedStockOut:
    if body.purchase_date > farm_today():
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Tanggal tidak boleh di masa depan."
        )
    db.add(
        FeedBatch(
            farm_id=owner.farm_id,
            feed_type="Pakan layer",
            supplier=body.supplier.strip(),
            batch_code="",
            received_date=body.purchase_date,
            quantity_kg=body.quantity_kg,
            price_total=body.price_total,
            notes=body.notes.strip(),
            created_by=owner.id,
        )
    )
    db.commit()
    return get_feed_stock(db, owner)


@router.post("/feed/count", status_code=status.HTTP_201_CREATED)
def count_feed(body: FeedCountIn, db: DbSession, owner: OwnerUser) -> FeedStockOut:
    delta = body.counted_kg - feed_stock_kg(db, owner.farm_id)
    if delta != 0:
        db.add(
            StockAdjustment(
                farm_id=owner.farm_id,
                adjust_date=farm_today(),
                item=StockItem.FEED,
                delta=delta,
                counted=body.counted_kg,
                reason=body.reason.strip(),
                created_by=owner.id,
            )
        )
        db.commit()
    return get_feed_stock(db, owner)
