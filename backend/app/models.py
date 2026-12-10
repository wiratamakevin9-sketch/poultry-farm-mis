import enum
import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    Sequence,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Role(enum.StrEnum):
    OWNER = "OWNER"
    WORKER = "WORKER"


class ConflictReason(enum.StrEnum):
    VERSION = "VERSION"  # same record edited on two devices
    DUPLICATE_DAY = "DUPLICATE_DAY"  # two records for the same house and day


class ConflictStatus(enum.StrEnum):
    OPEN = "OPEN"
    RESOLVED = "RESOLVED"


class PhotoKind(enum.StrEnum):
    TRAY = "TRAY"  # egg tray photo (optional UC4 attachment)
    HEALTH = "HEALTH"  # health observation photo
    BIOSECURITY = "BIOSECURITY"  # UC13 biosecurity activity photo


class BiosecurityType(enum.StrEnum):
    CLEANING = "CLEANING"
    DISINFECTION = "DISINFECTION"
    FOOTBATH_CHANGE = "FOOTBATH_CHANGE"
    PEST_CONTROL = "PEST_CONTROL"
    VISITOR_ENTRY = "VISITOR_ENTRY"
    VEHICLE_ENTRY = "VEHICLE_ENTRY"
    DEAD_BIRD_DISPOSAL = "DEAD_BIRD_DISPOSAL"
    VACCINATION = "VACCINATION"
    OTHER = "OTHER"


class TrayCategory(enum.StrEnum):
    GOOD_REMAINDER = "GOOD_REMAINDER"  # the last, partly filled tray of good eggs
    CRACKED = "CRACKED"
    DIRTY = "DIRTY"


class ObservationStatus(enum.StrEnum):
    NEW = "NEW"  # not opened by the owner yet ("Baru")
    SEEN = "SEEN"
    FORWARDED = "FORWARDED"  # sent to the veterinarian
    CLOSED = "CLOSED"


class ForwardChannel(enum.StrEnum):
    WHATSAPP = "WHATSAPP"
    EMAIL = "EMAIL"
    OTHER = "OTHER"


class VaccineMethod(enum.StrEnum):
    DRINKING_WATER = "DRINKING_WATER"
    EYE_DROP = "EYE_DROP"
    INJECTION = "INJECTION"
    SPRAY = "SPRAY"
    OTHER = "OTHER"


class EggGrade(enum.StrEnum):
    GOOD = "GOOD"
    CRACKED = "CRACKED"
    DIRTY = "DIRTY"
    WITHHELD = "WITHHELD"  # laid during a withdrawal period; never sold (ADR 0003)


class StockItem(enum.StrEnum):
    EGG_GOOD = "EGG_GOOD"
    EGG_CRACKED = "EGG_CRACKED"
    EGG_DIRTY = "EGG_DIRTY"
    EGG_WITHHELD = "EGG_WITHHELD"
    FEED = "FEED"  # kg


class ConflictResolution(enum.StrEnum):
    KEEP_SERVER = "KEEP_SERVER"
    TAKE_DEVICE = "TAKE_DEVICE"
    MERGED = "MERGED"


def _enum(cls: type[enum.Enum], name: str) -> Enum:
    # Stored as VARCHAR + CHECK, which is easier to migrate than a native PG enum.
    return Enum(cls, name=name, native_enum=False, length=20)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Farm(TimestampMixin, Base):
    """One poultry farm (tenant). Every table with farm data points here via farm_id."""

    __tablename__ = "farms"
    __table_args__ = (
        CheckConstraint("egg_weight_g > 0", name="farm_egg_weight_positive"),
        CheckConstraint("eggs_per_tray > 0", name="farm_eggs_per_tray_positive"),
        CheckConstraint("feed_low_days > 0", name="farm_feed_low_days_positive"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100))
    address: Mapped[str] = mapped_column(Text, default="", server_default="")
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    egg_weight_g: Mapped[int] = mapped_column(Integer, default=62, server_default="62")
    eggs_per_tray: Mapped[int] = mapped_column(Integer, default=30, server_default="30")
    feed_low_days: Mapped[int] = mapped_column(Integer, default=7, server_default="7")
    timezone: Mapped[str] = mapped_column(
        String(50), default="Asia/Makassar", server_default="Asia/Makassar"
    )
    # Incremented when farm test data is reset/reseeded so worker IndexedDB caches reset cleanly.
    data_epoch: Mapped[int] = mapped_column(Integer, default=0, server_default="0")


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    full_name: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(_enum(Role, "user_role"))
    is_active: Mapped[bool] = mapped_column(default=True)
    # Increased on password reset or deactivation; old tokens stop working.
    token_version: Mapped[int] = mapped_column(Integer, default=0)


class ChickenHouse(TimestampMixin, Base):
    __tablename__ = "chicken_houses"
    __table_args__ = (
        CheckConstraint("capacity > 0", name="capacity_positive"),
        UniqueConstraint("farm_id", "name", name="uq_chicken_houses_farm_name"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    name: Mapped[str] = mapped_column(String(50))
    capacity: Mapped[int] = mapped_column(Integer)
    is_active: Mapped[bool] = mapped_column(default=True)


class Flock(TimestampMixin, Base):
    __tablename__ = "flocks"
    __table_args__ = (
        CheckConstraint("initial_bird_count > 0", name="initial_bird_count_positive"),
        # One active flock per house.
        Index(
            "uq_flocks_one_active_per_house",
            "house_id",
            unique=True,
            postgresql_where=text("is_active"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    house_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chicken_houses.id"))
    breed: Mapped[str] = mapped_column(String(100))
    placement_date: Mapped[date] = mapped_column(Date)
    initial_bird_count: Mapped[int] = mapped_column(Integer)
    is_active: Mapped[bool] = mapped_column(default=True)


# Global, ever-increasing number stamped on every change to a daily record.
# The pull cursor is the highest change_seq a device has seen.
change_seq = Sequence("daily_record_change_seq")


class DailyRecord(Base):
    __tablename__ = "daily_records"
    __table_args__ = (
        CheckConstraint(
            "eggs_good >= 0 AND eggs_cracked >= 0 AND eggs_rejected >= 0 AND eggs_dirty >= 0"
            " AND dead >= 0 AND culled >= 0",
            name="counts_not_negative",
        ),
        CheckConstraint("feed_kg > 0", name="feed_positive"),
        CheckConstraint("water_liters IS NULL OR water_liters >= 0", name="water_not_negative"),
        # One record per house per day, ignoring soft-deleted records.
        Index(
            "uq_daily_records_house_date",
            "house_id",
            "record_date",
            unique=True,
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )

    # Generated on the device, so pushing the same record twice never duplicates it.
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    house_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chicken_houses.id"))
    flock_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("flocks.id"))
    record_date: Mapped[date] = mapped_column(Date)
    eggs_good: Mapped[int] = mapped_column(Integer)
    eggs_cracked: Mapped[int] = mapped_column(Integer)
    eggs_rejected: Mapped[int] = mapped_column(Integer)
    eggs_dirty: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    feed_kg: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    feed_batch_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("feed_batches.id"), nullable=True
    )
    water_liters: Mapped[Decimal | None] = mapped_column(Numeric(8, 1))
    dead: Mapped[int] = mapped_column(Integer)
    culled: Mapped[int] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")
    version: Mapped[int] = mapped_column(Integer, default=1)
    change_seq: Mapped[int] = mapped_column(BigInteger, change_seq, index=True)
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    updated_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    client_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    server_updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SyncConflict(Base):
    __tablename__ = "sync_conflicts"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    # The record kept on the server.
    record_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("daily_records.id"))
    # The record id the device sent (differs from record_id for DUPLICATE_DAY).
    device_record_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    house_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chicken_houses.id"))
    record_date: Mapped[date] = mapped_column(Date)
    reason: Mapped[ConflictReason] = mapped_column(_enum(ConflictReason, "conflict_reason"))
    # The device copy, kept even after the conflict is resolved.
    device_payload: Mapped[dict] = mapped_column(JSONB)
    server_version: Mapped[int] = mapped_column(Integer)
    submitted_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    status: Mapped[ConflictStatus] = mapped_column(
        _enum(ConflictStatus, "conflict_status"), default=ConflictStatus.OPEN
    )
    resolution: Mapped[ConflictResolution | None] = mapped_column(
        _enum(ConflictResolution, "conflict_resolution")
    )
    resolved_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Photo(Base):
    """A photo taken on a phone (ADR 0002). The file lives in settings.photo_dir."""

    __tablename__ = "photos"
    __table_args__ = (
        CheckConstraint(
            "(kind = 'TRAY' AND house_id IS NOT NULL AND record_date IS NOT NULL AND tray_category IS NOT NULL)"
            " OR (kind = 'HEALTH' AND house_id IS NOT NULL AND observation_id IS NOT NULL)"
            " OR (kind = 'BIOSECURITY' AND biosecurity_id IS NOT NULL)",
            name="photo_parent",
        ),
        Index("ix_photos_house_date", "house_id", "record_date"),
    )

    # Generated on the phone, so uploading the same photo twice stores it once.
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    kind: Mapped[PhotoKind] = mapped_column(_enum(PhotoKind, "photo_kind"))
    house_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("chicken_houses.id"), nullable=True)
    # TRAY photos belong to the daily record of this house and day.
    record_date: Mapped[date | None] = mapped_column(Date)
    tray_category: Mapped[TrayCategory | None] = mapped_column(_enum(TrayCategory, "tray_category"))
    # Eggs on the tray as counted by the worker: the training label for Iteration 3.
    label_count: Mapped[int | None] = mapped_column(Integer)
    # HEALTH photos belong to a health observation.
    observation_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, index=True)
    # BIOSECURITY photos belong to a biosecurity activity.
    biosecurity_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, index=True)
    file_path: Mapped[str] = mapped_column(String(255))  # relative to settings.photo_dir
    size_bytes: Mapped[int] = mapped_column(Integer)
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    taken_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    uploaded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class HealthObservation(Base):
    """What a worker saw in a house (UC4 symptoms + UC10). Never a diagnosis."""

    __tablename__ = "health_observations"
    __table_args__ = (
        CheckConstraint(
            "affected_count IS NULL OR affected_count >= 0", name="affected_not_negative"
        ),
        Index("ix_health_observations_status", "status"),
    )

    # Generated on the phone, so sending it twice stores it once.
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    house_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chicken_houses.id"))
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Codes from app.symptoms.SYMPTOMS.
    symptoms: Mapped[list[str]] = mapped_column(JSONB, default=list)
    other_symptoms: Mapped[str] = mapped_column(Text, default="")
    affected_count: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[ObservationStatus] = mapped_column(
        _enum(ObservationStatus, "observation_status"), default=ObservationStatus.NEW
    )
    forwarded_via: Mapped[ForwardChannel | None] = mapped_column(
        _enum(ForwardChannel, "forward_channel")
    )
    vet_advice: Mapped[str] = mapped_column(Text, default="")
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    forwarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class VaccinationSchedule(TimestampMixin, Base):
    """A vaccination planned by the owner and confirmed by a worker (ADR 0003)."""

    __tablename__ = "vaccination_schedules"
    __table_args__ = (Index("ix_vaccination_schedules_date", "scheduled_date"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    house_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chicken_houses.id"))
    scheduled_date: Mapped[date] = mapped_column(Date)
    vaccine_name: Mapped[str] = mapped_column(String(100))
    method: Mapped[VaccineMethod] = mapped_column(_enum(VaccineMethod, "vaccine_method"))
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    # Filled in when a worker confirms it (possibly offline, synced later).
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    done_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    done_note: Mapped[str] = mapped_column(Text, default="")


class Treatment(TimestampMixin, Base):
    """Medicine given to a house, recorded by the owner (ADR 0003).

    Eggs laid from start_date to end_date + withdrawal_days are withheld and cannot be
    sold; they are sellable again from end_date + withdrawal_days + 1.
    """

    __tablename__ = "treatments"
    __table_args__ = (
        CheckConstraint("end_date >= start_date", name="treatment_dates_in_order"),
        CheckConstraint("withdrawal_days >= 0", name="withdrawal_not_negative"),
        Index("ix_treatments_house_dates", "house_id", "start_date", "end_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    house_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chicken_houses.id"))
    medicine_name: Mapped[str] = mapped_column(String(100))
    dose: Mapped[str] = mapped_column(Text, default="")  # dose and how it is given
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    withdrawal_days: Mapped[int] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))


class EggDisposal(Base):
    """Eggs thrown away, e.g. withheld eggs after a treatment."""

    __tablename__ = "egg_disposals"
    __table_args__ = (CheckConstraint("quantity > 0", name="disposal_quantity_positive"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    disposal_date: Mapped[date] = mapped_column(Date)
    grade: Mapped[EggGrade] = mapped_column(_enum(EggGrade, "egg_grade"))
    quantity: Mapped[int] = mapped_column(Integer)  # eggs
    reason: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class StockAdjustment(Base):
    """A correction after counting the real stock (stock opname)."""

    __tablename__ = "stock_adjustments"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    adjust_date: Mapped[date] = mapped_column(Date)
    item: Mapped[StockItem] = mapped_column(_enum(StockItem, "stock_item"))
    feed_batch_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("feed_batches.id"), nullable=True
    )
    # Eggs for egg items, kg for feed. Positive adds to the stock.
    delta: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    counted: Mapped[Decimal] = mapped_column(Numeric(12, 2))  # what the owner counted
    reason: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Buyer(TimestampMixin, Base):
    __tablename__ = "buyers"
    __table_args__ = (UniqueConstraint("farm_id", "name", name="uq_buyers_farm_name"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(30), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(default=True)


class EggSale(Base):
    """Eggs sold in kg at a price per kg (ADR 0003). Withheld eggs are never sold."""

    __tablename__ = "egg_sales"
    __table_args__ = (
        CheckConstraint("grade IN ('GOOD', 'CRACKED', 'DIRTY')", name="sale_grade_sellable"),
        CheckConstraint("quantity > 0", name="sale_quantity_positive"),
        CheckConstraint("weight_kg > 0", name="sale_weight_positive"),
        CheckConstraint("price_per_kg >= 0", name="sale_price_not_negative"),
        Index("ix_egg_sales_date", "sale_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    sale_date: Mapped[date] = mapped_column(Date)
    buyer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("buyers.id"))
    grade: Mapped[EggGrade] = mapped_column(_enum(EggGrade, "egg_grade"))
    quantity: Mapped[int] = mapped_column(Integer)  # eggs, taken out of the stock
    quantity_estimated: Mapped[bool] = mapped_column(default=False)  # from kg / egg weight
    weight_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    price_per_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class FeedPurchase(Base):
    """Legacy feed purchases table (kept for migration compatibility; new data uses FeedBatch)."""

    __tablename__ = "feed_purchases"
    __table_args__ = (CheckConstraint("quantity_kg > 0", name="feed_quantity_positive"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    purchase_date: Mapped[date] = mapped_column(Date)
    quantity_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    supplier: Mapped[str] = mapped_column(String(100), default="")
    price_total: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class FeedBatch(Base):
    """UC14: a feed purchase / lot tracked per batch with FIFO consumption."""

    __tablename__ = "feed_batches"
    __table_args__ = (
        CheckConstraint("quantity_kg > 0", name="feed_batch_quantity_positive"),
        Index("ix_feed_batches_farm_date", "farm_id", "received_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    feed_type: Mapped[str] = mapped_column(String(100), default="Pakan layer")
    supplier: Mapped[str] = mapped_column(String(100), default="")
    batch_code: Mapped[str] = mapped_column(String(100), default="")
    received_date: Mapped[date] = mapped_column(Date)
    quantity_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    price_total: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class DailyWeather(Base):
    """UC4: daily weather per farm fetched from Open-Meteo when online."""

    __tablename__ = "daily_weather"
    __table_args__ = (
        UniqueConstraint("farm_id", "weather_date", name="uq_daily_weather_farm_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    weather_date: Mapped[date] = mapped_column(Date)
    temp_max_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    temp_min_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    humidity_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    rain_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BiosecurityActivity(Base):
    """UC13: offline-capable flock/farm biosecurity activity log."""

    __tablename__ = "biosecurity_activities"
    __table_args__ = (Index("ix_biosecurity_farm_time", "farm_id", "performed_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    # NULL means whole farm (seluruh peternakan).
    house_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("chicken_houses.id"), nullable=True)
    activity_type: Mapped[BiosecurityType] = mapped_column(
        Enum(BiosecurityType, name="biosecurity_type", native_enum=False, length=30)
    )
    performed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    product_used: Mapped[str] = mapped_column(String(150), default="", server_default="")
    notes: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class NotebookDraft(TimestampMixin, Base):
    """UC5: Gemini-extracted draft daily records from a notebook photo (never auto-saved)."""

    __tablename__ = "notebook_drafts"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    file_path: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20), default="EXTRACTED", server_default="EXTRACTED")
    drafts_json: Mapped[list] = mapped_column(JSON, default=list)
    error_message: Mapped[str] = mapped_column(Text, default="", server_default="")
    taken_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))


class VoiceNote(Base):
    """UC6: Worker voice note transcribed & extracted via Gemini (never auto-saved)."""

    __tablename__ = "voice_notes"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    house_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("chicken_houses.id"), nullable=True)
    file_path: Mapped[str] = mapped_column(String(255))
    mime_type: Mapped[str] = mapped_column(String(80))
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="EXTRACTED", server_default="EXTRACTED")
    transcript: Mapped[str] = mapped_column(Text, default="", server_default="")
    extracted_json: Mapped[dict] = mapped_column(JSON, default=dict)
    applied_target: Mapped[str | None] = mapped_column(String(30), nullable=True)
    error_message: Mapped[str] = mapped_column(Text, default="", server_default="")
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AnomalyModel(Base):
    """UC7: Per-farm lightweight JSON anomaly detection model (< 100 KB)."""

    __tablename__ = "anomaly_models"
    __table_args__ = (Index("ix_anomaly_models_farm_trained", "farm_id", "trained_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    version: Mapped[str] = mapped_column(String(80))
    method: Mapped[str] = mapped_column(String(50), default="robust_zscore_mad")
    model_json: Mapped[dict] = mapped_column(JSON)
    metrics_json: Mapped[dict] = mapped_column(JSON, default=dict)
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class Alert(TimestampMixin, Base):
    """UC8/UC10: Production anomaly alert deduplicated by daily record_id."""

    __tablename__ = "alerts"
    __table_args__ = (
        UniqueConstraint("farm_id", "record_id", name="uq_alerts_farm_record"),
        Index("ix_alerts_farm_date", "farm_id", "record_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    house_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chicken_houses.id"))
    flock_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("flocks.id"))
    record_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("daily_records.id"), index=True)
    record_date: Mapped[date] = mapped_column(Date)
    severity: Mapped[str] = mapped_column(String(20))  # WARNING or CRITICAL
    status: Mapped[str] = mapped_column(String(20), default="NEW", server_default="NEW")
    summary: Mapped[str] = mapped_column(Text, default="", server_default="")
    score: Mapped[float] = mapped_column(Float, default=0.0, server_default="0")
    changes_json: Mapped[list] = mapped_column(JSON, default=list)
    metrics_json: Mapped[dict] = mapped_column(JSON, default=dict)
    model_version: Mapped[str] = mapped_column(String(80), default="fallback-rules-v1")
    ranked_causes_json: Mapped[list] = mapped_column(JSON, default=list)
    urgent_mortality: Mapped[bool] = mapped_column(default=False)
    forwarded_via: Mapped[str | None] = mapped_column(String(20), nullable=True)
    vet_advice: Mapped[str] = mapped_column(Text, default="", server_default="")
    outcome_code: Mapped[str | None] = mapped_column(String(60), nullable=True)
    outcome_note: Mapped[str] = mapped_column(Text, default="", server_default="")
    treatment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("treatments.id"), nullable=True)
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    forwarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AlertFollowup(Base):
    """UC10: Follow-up action taken on a health alert (what, who, when)."""

    __tablename__ = "alert_followups"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    alert_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("alerts.id", ondelete="CASCADE"), index=True)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    action: Mapped[str] = mapped_column(Text)
    actor_name: Mapped[str] = mapped_column(String(100))
    performed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AssistantLog(Base):
    """UC11: Audit & evaluation log of owner questions to the Gemini farm assistant."""

    __tablename__ = "assistant_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    farm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("farms.id"), index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    question: Mapped[str] = mapped_column(Text)
    citations_json: Mapped[list] = mapped_column(JSON, default=list)
    answer: Mapped[str] = mapped_column(Text)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    model: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
