"""Farm-scoped testing utilities: seed realistic dummy data or reset all operational farm data.

Accessible to both OWNER and WORKER within their own farm_id so all users of a farm can test
workflows end-to-end. Strictly isolated by farm_id and never touches other farms or user accounts.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
import uuid

from fastapi import APIRouter
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.anomaly_service import evaluate_and_upsert_alert, retrain_farm_model
from app.config import settings
from app.deps import CurrentUser, DbSession
from app.farm_time import farm_today
from app.models import (
    Alert,
    AlertFollowup,
    AnomalyModel,
    AssistantLog,
    BiosecurityActivity,
    BiosecurityType,
    Buyer,
    ChickenHouse,
    DailyRecord,
    DailyWeather,
    EggDisposal,
    EggGrade,
    EggSale,
    Farm,
    FeedBatch,
    FeedPurchase,
    Flock,
    HealthObservation,
    NotebookDraft,
    ObservationStatus,
    Photo,
    Role,
    StockAdjustment,
    SyncConflict,
    Treatment,
    User,
    VaccinationSchedule,
    VaccineMethod,
    VoiceNote,
)
from app.records import lock_record_writes, next_change_seq

router = APIRouter(prefix="/api/test-data", tags=["test-data"])


def _safe_unlink(rel_path: str) -> None:
    if not rel_path:
        return
    base = Path(settings.photo_dir).resolve()
    target = (base / rel_path).resolve()
    try:
        target.relative_to(base)
    except ValueError:
        return
    if target.is_file():
        target.unlink(missing_ok=True)


def _clear_farm_operational_data(db: Session, farm_id: uuid.UUID) -> dict[str, int]:
    """Delete all operational data for one farm while keeping Farm, Users, Houses, and Flocks."""
    photo_paths = list(
        db.scalars(select(Photo.file_path).where(Photo.farm_id == farm_id))
    )
    notebook_paths = list(
        db.scalars(select(NotebookDraft.file_path).where(NotebookDraft.farm_id == farm_id))
    )
    voice_paths = list(
        db.scalars(select(VoiceNote.file_path).where(VoiceNote.farm_id == farm_id))
    )

    counts: dict[str, int] = {}
    ordered_models = [
        ("alert_followups", AlertFollowup),
        ("alerts", Alert),
        ("anomaly_models", AnomalyModel),
        ("sync_conflicts", SyncConflict),
        ("assistant_logs", AssistantLog),
        ("notebook_drafts", NotebookDraft),
        ("voice_notes", VoiceNote),
        ("photos", Photo),
        ("health_observations", HealthObservation),
        ("biosecurity_activities", BiosecurityActivity),
        ("vaccinations", VaccinationSchedule),
        ("treatments", Treatment),
        ("egg_sales", EggSale),
        ("buyers", Buyer),
        ("egg_disposals", EggDisposal),
        ("stock_adjustments", StockAdjustment),
        ("daily_records", DailyRecord),
        ("feed_batches", FeedBatch),
        ("feed_purchases", FeedPurchase),
        ("daily_weather", DailyWeather),
    ]
    for key, model in ordered_models:
        res = db.execute(delete(model).where(model.farm_id == farm_id))
        counts[key] = int(res.rowcount or 0)

    db.flush()

    for rel in [*photo_paths, *notebook_paths, *voice_paths]:
        _safe_unlink(rel)

    return counts


def _ensure_houses_and_flocks(db: Session, farm_id: uuid.UUID) -> list[tuple[ChickenHouse, Flock]]:
    today = farm_today()
    houses = list(
        db.scalars(
            select(ChickenHouse)
            .where(ChickenHouse.farm_id == farm_id, ChickenHouse.is_active)
            .order_by(ChickenHouse.name)
        )
    )
    if not houses:
        for idx in range(1, 5):
            h = ChickenHouse(farm_id=farm_id, name=f"Kandang {idx}", capacity=5000, is_active=True)
            db.add(h)
            houses.append(h)
        db.flush()

    pairs: list[tuple[ChickenHouse, Flock]] = []
    for house in houses:
        flock = db.scalar(
            select(Flock).where(
                Flock.farm_id == farm_id, Flock.house_id == house.id, Flock.is_active
            )
        )
        if flock is None:
            flock = Flock(
                farm_id=farm_id,
                house_id=house.id,
                breed="Isa Brown",
                placement_date=today - timedelta(days=180),
                initial_bird_count=house.capacity,
                is_active=True,
            )
            db.add(flock)
            db.flush()
        pairs.append((house, flock))
    return pairs


@router.post("/reset")
def reset_farm_data(db: DbSession, user: CurrentUser) -> dict:
    """Clear all operational records for the user's farm so owners and workers start clean."""
    lock_record_writes(db)
    deleted = _clear_farm_operational_data(db, user.farm_id)
    farm = db.get(Farm, user.farm_id)
    epoch = 1
    if farm is not None:
        farm.data_epoch = (farm.data_epoch or 0) + 1
        epoch = farm.data_epoch
    db.commit()
    return {
        "action": "reset",
        "data_epoch": epoch,
        "deleted": deleted,
        "message": "Semua data operasional peternakan berhasil dihapus. Akun, profil peternakan, dan kandang tetap tersimpan.",
    }


@router.post("/seed-dummy")
def seed_dummy_data(db: DbSession, user: CurrentUser) -> dict:
    """Reset operational data and seed 28 days of realistic synthetic testing data for the farm."""
    lock_record_writes(db)
    _clear_farm_operational_data(db, user.farm_id)

    today = farm_today()
    now = datetime.now(UTC)
    pairs = _ensure_houses_and_flocks(db, user.farm_id)

    # Attribute worker-originated records to active farm workers so workers & owner both see them.
    workers = list(
        db.scalars(
            select(User)
            .where(User.farm_id == user.farm_id, User.role == Role.WORKER, User.is_active)
            .order_by(User.username)
        )
    )
    owners = list(
        db.scalars(
            select(User)
            .where(User.farm_id == user.farm_id, User.role == Role.OWNER, User.is_active)
            .order_by(User.username)
        )
    )
    primary_worker = workers[0] if workers else user
    primary_owner = owners[0] if owners else user

    # 1. Feed batches (FIFO)
    batch_old = FeedBatch(
        farm_id=user.farm_id,
        feed_type="Pakan Layer Fase 1",
        supplier="PT Pakan Nusantara",
        batch_code="DUMMY-LOT-A",
        received_date=today - timedelta(days=25),
        quantity_kg=Decimal("58000.00"),
        price_total=Decimal("377000000.00"),
        expiry_date=today + timedelta(days=60),
        notes="Batch uji coba 1 (FIFO lebih lama)",
        created_by=primary_owner.id,
    )
    batch_new = FeedBatch(
        farm_id=user.farm_id,
        feed_type="Pakan Layer Fase 1",
        supplier="PT Pakan Nusantara",
        batch_code="DUMMY-LOT-B",
        received_date=today - timedelta(days=5),
        quantity_kg=Decimal("30000.00"),
        price_total=Decimal("198000000.00"),
        expiry_date=today + timedelta(days=90),
        notes="Batch uji coba 2",
        created_by=primary_owner.id,
    )
    db.add_all([batch_old, batch_new])
    db.flush()

    # 2. Weather for the last 14 days (synthetic Bali weather)
    weather_count = 0
    for offset in range(13, -1, -1):
        day = today - timedelta(days=offset)
        hot_day = offset <= 1
        db.add(
            DailyWeather(
                farm_id=user.farm_id,
                weather_date=day,
                temp_max_c=34.8 if hot_day else round(30.5 + (offset % 4) * 0.6, 1),
                temp_min_c=25.1 if hot_day else round(23.5 + (offset % 3) * 0.4, 1),
                humidity_pct=84.0 if hot_day else float(74 + (offset % 6) * 2),
                rain_mm=0.0 if hot_day else float((offset % 3) * 4.5),
            )
        )
        weather_count += 1
    db.flush()

    # 3. Daily records (28 days) across all houses
    baseline_records: list[DailyRecord] = []
    anomaly_record: DailyRecord | None = None

    for day_offset in range(27, -1, -1):
        rec_date = today - timedelta(days=day_offset)
        batch_id = batch_old.id if day_offset > 5 else batch_new.id
        for h_idx, (house, flock) in enumerate(pairs):
            birds = flock.initial_bird_count
            is_anomaly_day = h_idx == 0 and day_offset == 0

            if is_anomaly_day:
                # Inject a clear synthetic production drop so UC8/UC9 creates an open alert.
                hdp_rate = 0.64
                feed_per_bird_kg = 0.088
                dead = max(12, int(birds * 0.003))
                culled = 2
                note = "[Data dummy] Penurunan telur & nafsu makan untuk simulasi peringatan"
            else:
                variation = ((day_offset + h_idx * 3) % 5 - 2) * 0.007
                hdp_rate = 0.855 - h_idx * 0.012 + variation
                feed_per_bird_kg = 0.114 + ((day_offset + h_idx) % 3 - 1) * 0.002
                dead = 1 if (day_offset + h_idx) % 2 == 0 else 0
                culled = 0
                note = "[Data dummy] Produksi normal"

            total_eggs = max(10, int(round(birds * hdp_rate)))
            cracked = max(1, int(round(total_eggs * 0.008)))
            dirty = max(1, int(round(total_eggs * 0.005)))
            rejected = max(0, int(round(total_eggs * 0.002)))
            good = max(0, total_eggs - cracked - dirty - rejected)
            feed_kg = Decimal(str(round(birds * feed_per_bird_kg, 2)))
            water_l = Decimal(str(round(birds * 0.22, 1)))
            actor = workers[h_idx % len(workers)] if workers else primary_worker

            rec = DailyRecord(
                id=uuid.uuid4(),
                farm_id=user.farm_id,
                house_id=house.id,
                flock_id=flock.id,
                record_date=rec_date,
                eggs_good=good,
                eggs_cracked=cracked,
                eggs_dirty=dirty,
                eggs_rejected=rejected,
                feed_kg=feed_kg,
                feed_batch_id=batch_id,
                water_liters=water_l,
                dead=dead,
                culled=culled,
                notes=note,
                version=1,
                change_seq=next_change_seq(db),
                created_by=actor.id,
                updated_by=actor.id,
                client_updated_at=now - timedelta(days=day_offset),
            )
            db.add(rec)
            if is_anomaly_day:
                anomaly_record = rec
            else:
                baseline_records.append(rec)

    db.flush()

    # 4. Health observations (one per active worker, or one for current user)
    obs_actors = workers if workers else [primary_worker]
    obs_count = 0
    for idx, actor in enumerate(obs_actors):
        target_house = pairs[idx % len(pairs)][0]
        db.add(
            HealthObservation(
                id=uuid.uuid4(),
                farm_id=user.farm_id,
                house_id=target_house.id,
                observed_at=now - timedelta(hours=3 + idx),
                symptoms=["LETHARGIC", "DROP_FEED"],
                other_symptoms="",
                affected_count=15,
                notes="[Data dummy] Beberapa ayam terlihat lesu di sisi utara kandang.",
                status=ObservationStatus.NEW,
                created_by=actor.id,
            )
        )
        obs_count += 1
    db.flush()

    # 5. Biosecurity activities (UC13)
    bio_entries = [
        (pairs[0][0].id, BiosecurityType.DISINFECTION, "Rodalon 10%", 4),
        (pairs[-1][0].id, BiosecurityType.CLEANING, "Kapur & semprot lantai", 2),
        (None, BiosecurityType.FOOTBATH_CHANGE, "Antisep", 1),
    ]
    for idx, (hid, btype, product, days_ago) in enumerate(bio_entries):
        actor = obs_actors[idx % len(obs_actors)]
        db.add(
            BiosecurityActivity(
                id=uuid.uuid4(),
                farm_id=user.farm_id,
                house_id=hid,
                activity_type=btype,
                performed_at=now - timedelta(days=days_ago),
                product_used=product,
                notes="[Data dummy] Kegiatan biosekuriti rutin.",
                created_by=actor.id,
            )
        )

    # 6. Vaccinations (1 done recently, 1 due today so worker sees "Hari ini" tasks)
    db.add(
        VaccinationSchedule(
            farm_id=user.farm_id,
            house_id=pairs[0][0].id,
            scheduled_date=today - timedelta(days=5),
            vaccine_name="ND-IB Booster",
            method=VaccineMethod.DRINKING_WATER,
            notes="[Data dummy] Vaksinasi rutin.",
            created_by=primary_owner.id,
            done_at=now - timedelta(days=5),
            done_by=primary_worker.id,
            done_note="Selesai diminum semua ayam.",
        )
    )
    db.add(
        VaccinationSchedule(
            farm_id=user.farm_id,
            house_id=pairs[min(1, len(pairs) - 1)][0].id,
            scheduled_date=today,
            vaccine_name="AI H5N1",
            method=VaccineMethod.SPRAY,
            notes="[Data dummy] Jadwal vaksinasi hari ini.",
            created_by=primary_owner.id,
        )
    )

    # 7. Active treatment with withdrawal period on the last house
    db.add(
        Treatment(
            farm_id=user.farm_id,
            house_id=pairs[-1][0].id,
            medicine_name="Vitamin & Antibiotik Contoh",
            dose="1 g per liter air minum",
            start_date=today - timedelta(days=1),
            end_date=today + timedelta(days=1),
            withdrawal_days=3,
            notes="[Data dummy] Simulasi masa henti obat.",
            created_by=primary_owner.id,
        )
    )

    # 8. Buyers & Egg sales
    buyer_a = Buyer(
        farm_id=user.farm_id,
        name="Toko Telur Sari",
        phone="081234567890",
        notes="[Data dummy] Pelanggan tetap pasar Klungkung",
    )
    buyer_b = Buyer(
        farm_id=user.farm_id,
        name="Warung Bali Makmur",
        phone="081987654321",
        notes="[Data dummy] Ambil rutin mingguan",
    )
    db.add_all([buyer_a, buyer_b])
    db.flush()

    sales_specs = [
        (10, buyer_a.id, EggGrade.GOOD, Decimal("240.00"), Decimal("27000.00")),
        (7, buyer_b.id, EggGrade.GOOD, Decimal("180.00"), Decimal("27500.00")),
        (4, buyer_a.id, EggGrade.GOOD, Decimal("310.00"), Decimal("28000.00")),
        (2, buyer_b.id, EggGrade.CRACKED, Decimal("25.00"), Decimal("19000.00")),
        (1, buyer_a.id, EggGrade.GOOD, Decimal("260.00"), Decimal("28000.00")),
    ]
    for days_ago, bid, grade, weight_kg, price in sales_specs:
        qty = int(round(float(weight_kg) * 1000 / 62))
        db.add(
            EggSale(
                farm_id=user.farm_id,
                sale_date=today - timedelta(days=days_ago),
                buyer_id=bid,
                grade=grade,
                quantity=qty,
                quantity_estimated=True,
                weight_kg=weight_kg,
                price_per_kg=price,
                total=(weight_kg * price).quantize(Decimal("0.01")),
                notes="[Data dummy] Penjualan contoh",
                created_by=primary_owner.id,
            )
        )

    db.flush()

    # 9. Train UC7 model and evaluate the injected anomaly record (UC8 + UC9)
    retrain_farm_model(db, user.farm_id, created_by=primary_owner.id)
    alert_count = 0
    if anomaly_record is not None:
        alert = evaluate_and_upsert_alert(db, anomaly_record)
        if alert is not None:
            alert_count = 1

    farm = db.get(Farm, user.farm_id)
    epoch = 1
    if farm is not None:
        farm.data_epoch = (farm.data_epoch or 0) + 1
        epoch = farm.data_epoch

    db.commit()

    return {
        "action": "seed_dummy",
        "data_epoch": epoch,
        "summary": {
            "records": len(baseline_records) + (1 if anomaly_record else 0),
            "alerts": alert_count,
            "feed_batches": 2,
            "weather_days": weather_count,
            "sales": len(sales_specs),
            "vaccinations": 2,
            "treatments": 1,
            "biosecurity": len(bio_entries),
            "observations": obs_count,
        },
        "message": "Data dummy berhasil ditambahkan untuk seluruh pengguna di peternakan ini (pemilik dan pekerja).",
    }
