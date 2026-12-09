"""UC13: Flock biosecurity activities (offline sync + unified history with vaccinations)."""

import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException, status
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.deps import CurrentUser, DbSession
from app.farm_time import farm_date, farm_today
from app.models import (
    BiosecurityActivity,
    BiosecurityType,
    ChickenHouse,
    Photo,
    User,
    VaccinationSchedule,
)
from app.schemas import (
    BiosecurityHistoryOut,
    BiosecurityIn,
    BiosecurityOut,
    BiosecurityPush,
    DisinfectionStatus,
    PushResponse,
    PushResult,
)

router = APIRouter(tags=["biosecurity"])

HISTORY_DAYS = 90


def _push_one(db: Session, raw: dict, user: User) -> PushResult:
    raw_id = str(raw.get("id", ""))
    try:
        incoming = BiosecurityIn.model_validate(raw)
    except ValidationError as exc:
        fields = {str(err["loc"][0]) for err in exc.errors() if err["loc"]}
        return PushResult(
            id=raw_id,
            status="rejected",
            errors={field: "Isian tidak valid." for field in fields} or {"_": "Data tidak valid."},
        )

    existing = db.get(BiosecurityActivity, incoming.id)
    if existing is not None:
        if existing.farm_id != user.farm_id or existing.created_by != user.id:
            return PushResult(
                id=raw_id, status="rejected", errors={"_": "ID kegiatan sudah dipakai."}
            )
        return PushResult(id=raw_id, status="accepted")

    if incoming.house_id is not None:
        house = db.get(ChickenHouse, incoming.house_id)
        if house is None or house.farm_id != user.farm_id:
            return PushResult(
                id=raw_id, status="rejected", errors={"house_id": "Kandang tidak ditemukan."}
            )

    if incoming.performed_at > datetime.now(UTC) + timedelta(minutes=10):
        return PushResult(
            id=raw_id,
            status="rejected",
            errors={"performed_at": "Waktu kegiatan tidak boleh di masa depan."},
        )

    db.add(
        BiosecurityActivity(
            id=incoming.id,
            farm_id=user.farm_id,
            house_id=incoming.house_id,
            activity_type=incoming.activity_type,
            performed_at=incoming.performed_at,
            product_used=incoming.product_used.strip(),
            notes=incoming.notes.strip(),
            created_by=user.id,
        )
    )
    db.flush()
    return PushResult(id=raw_id, status="accepted")


@router.post("/api/sync/biosecurity")
def push_biosecurity(body: BiosecurityPush, db: DbSession, user: CurrentUser) -> PushResponse:
    results = []
    for raw in body.activities:
        with db.begin_nested() as savepoint:
            result = _push_one(db, raw, user)
            if result.status == "rejected":
                savepoint.rollback()
        results.append(result)
    db.commit()
    return PushResponse(results=results)


def farm_biosecurity_entries(
    db: Session,
    farm_id: uuid.UUID,
    days: int = HISTORY_DAYS,
    house_id: uuid.UUID | None = None,
    activity_type: BiosecurityType | None = None,
) -> list[BiosecurityOut]:
    since = datetime.now(UTC) - timedelta(days=days)
    houses = {
        h.id: h.name for h in db.scalars(select(ChickenHouse).where(ChickenHouse.farm_id == farm_id))
    }
    users = {u.id: u.full_name for u in db.scalars(select(User).where(User.farm_id == farm_id))}
    photos_by_bio: dict[uuid.UUID, list[uuid.UUID]] = {}
    for p in db.scalars(
        select(Photo)
        .where(Photo.farm_id == farm_id, Photo.biosecurity_id.is_not(None))
        .order_by(Photo.taken_at)
    ):
        photos_by_bio.setdefault(p.biosecurity_id, []).append(p.id)

    query = select(BiosecurityActivity).where(
        BiosecurityActivity.farm_id == farm_id, BiosecurityActivity.performed_at >= since
    )
    if house_id is not None:
        query = query.where(BiosecurityActivity.house_id == house_id)
    if activity_type is not None:
        query = query.where(BiosecurityActivity.activity_type == activity_type)

    out: list[BiosecurityOut] = [
        BiosecurityOut(
            id=a.id,
            house_id=a.house_id,
            house_name=houses.get(a.house_id, "Seluruh peternakan")
            if a.house_id
            else "Seluruh peternakan",
            activity_type=a.activity_type,
            performed_at=a.performed_at,
            product_used=a.product_used,
            notes=a.notes,
            created_by=a.created_by,
            created_by_name=users.get(a.created_by, ""),
            photo_ids=photos_by_bio.get(a.id, []),
            source="ACTIVITY",
        )
        for a in db.scalars(query)
    ]

    # Confirmed vaccinations also appear in the unified Biosekuriti history (UC13).
    if activity_type is None or activity_type == BiosecurityType.VACCINATION:
        vq = select(VaccinationSchedule).where(
            VaccinationSchedule.farm_id == farm_id,
            VaccinationSchedule.done_at.is_not(None),
            VaccinationSchedule.done_at >= since,
        )
        if house_id is not None:
            vq = vq.where(VaccinationSchedule.house_id == house_id)
        for v in db.scalars(vq):
            note_parts = [p for p in (v.notes, v.done_note) if p]
            out.append(
                BiosecurityOut(
                    id=v.id,
                    house_id=v.house_id,
                    house_name=houses.get(v.house_id, "Kandang"),
                    activity_type=BiosecurityType.VACCINATION,
                    performed_at=v.done_at,
                    product_used=v.vaccine_name,
                    notes=" · ".join(note_parts),
                    created_by=v.done_by,
                    created_by_name=users.get(v.done_by, "") if v.done_by else "",
                    photo_ids=[],
                    source="VACCINATION_SCHEDULE",
                )
            )

    return sorted(out, key=lambda item: item.performed_at, reverse=True)


def disinfection_status_per_house(db: Session, farm_id: uuid.UUID) -> list[DisinfectionStatus]:
    today = farm_today()
    houses = list(
        db.scalars(
            select(ChickenHouse)
            .where(ChickenHouse.farm_id == farm_id, ChickenHouse.is_active)
            .order_by(ChickenHouse.name)
        )
    )
    disinfections = list(
        db.scalars(
            select(BiosecurityActivity)
            .where(
                BiosecurityActivity.farm_id == farm_id,
                BiosecurityActivity.activity_type == BiosecurityType.DISINFECTION,
            )
            .order_by(BiosecurityActivity.performed_at.desc())
        )
    )
    farm_wide_latest = next((d.performed_at for d in disinfections if d.house_id is None), None)
    out = []
    for h in houses:
        house_latest = next((d.performed_at for d in disinfections if d.house_id == h.id), None)
        candidates = [dt for dt in (house_latest, farm_wide_latest) if dt is not None]
        latest = max(candidates) if candidates else None
        days_since = (today - farm_date(latest)).days if latest is not None else None
        if days_since is not None and days_since < 0:
            days_since = 0
        out.append(
            DisinfectionStatus(
                house_id=h.id,
                house_name=h.name,
                last_disinfection_at=latest,
                days_since_disinfection=days_since,
            )
        )
    return out


@router.get("/api/biosecurity")
def list_biosecurity(
    db: DbSession,
    user: CurrentUser,
    house_id: uuid.UUID | None = None,
    activity_type: BiosecurityType | None = None,
    days: int = HISTORY_DAYS,
) -> BiosecurityHistoryOut:
    return BiosecurityHistoryOut(
        activities=farm_biosecurity_entries(db, user.farm_id, days, house_id, activity_type),
        disinfection_status=disinfection_status_per_house(db, user.farm_id),
    )


@router.post("/api/biosecurity", status_code=status.HTTP_201_CREATED)
def create_biosecurity(body: BiosecurityIn, db: DbSession, user: CurrentUser) -> BiosecurityOut:
    res = _push_one(db, body.model_dump(mode="json"), user)
    if res.status == "rejected":
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            " ".join(res.errors.values()) or "Data tidak valid.",
        )
    db.commit()
    entries = farm_biosecurity_entries(db, user.farm_id)
    return next(e for e in entries if e.id == body.id)
