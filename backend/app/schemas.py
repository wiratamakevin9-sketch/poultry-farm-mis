import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models import (
    BiosecurityType,
    ConflictReason,
    ConflictResolution,
    ConflictStatus,
    EggGrade,
    ForwardChannel,
    ObservationStatus,
    PhotoKind,
    Role,
    TrayCategory,
    VaccineMethod,
)


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------


class LoginRequest(BaseModel):
    username: str
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class UserOut(ORMModel):
    id: uuid.UUID
    farm_id: uuid.UUID
    farm_name: str = ""
    username: str
    full_name: str
    role: Role
    is_active: bool


class AuthConfig(BaseModel):
    registration_enabled: bool
    gemini_enabled: bool = False


class RegisterRequest(BaseModel):
    owner_name: str = Field(min_length=1, max_length=100)
    username: str = Field(min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9._]+$")
    password: str = Field(min_length=8, max_length=100)
    farm_name: str = Field(min_length=1, max_length=100)


class FarmOut(ORMModel):
    id: uuid.UUID
    name: str
    address: str
    latitude: float | None
    longitude: float | None
    egg_weight_g: int
    eggs_per_tray: int
    feed_low_days: int
    timezone: str
    created_at: datetime


class FarmUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    address: str | None = Field(default=None, max_length=500)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    egg_weight_g: int | None = Field(default=None, gt=0, le=200)
    eggs_per_tray: int | None = Field(default=None, gt=0, le=100)
    feed_low_days: int | None = Field(default=None, gt=0, le=90)
    timezone: str | None = Field(default=None, min_length=1, max_length=50)


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- users ----------

Username = Field(min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9._]+$")
Password = Field(min_length=6, max_length=100)


class UserCreate(BaseModel):
    username: str = Username
    full_name: str = Field(min_length=1, max_length=100)
    password: str = Password
    role: Role


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=100)
    role: Role | None = None
    is_active: bool | None = None


class PasswordReset(BaseModel):
    new_password: str = Password


# ---------- houses and flocks ----------


class HouseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    capacity: int = Field(gt=0)


class HouseUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)
    capacity: int | None = Field(default=None, gt=0)
    is_active: bool | None = None


class FlockOut(ORMModel):
    id: uuid.UUID
    house_id: uuid.UUID
    breed: str
    placement_date: date
    initial_bird_count: int
    is_active: bool


class FlockWithBirds(FlockOut):
    live_birds: int


class HouseOut(ORMModel):
    id: uuid.UUID
    name: str
    capacity: int
    is_active: bool
    active_flock: FlockWithBirds | None = None
    # Eggs laid today are withheld until this day (a treatment's withdrawal period).
    withdrawal_until: date | None = None


class FlockCreate(BaseModel):
    house_id: uuid.UUID
    breed: str = Field(min_length=1, max_length=100)
    placement_date: date
    initial_bird_count: int = Field(gt=0)


class FlockUpdate(BaseModel):
    breed: str | None = Field(default=None, min_length=1, max_length=100)
    placement_date: date | None = None
    initial_bird_count: int | None = Field(default=None, gt=0)
    is_active: bool | None = None


# ---------- daily records ----------


class RecordIn(BaseModel):
    """A daily record as sent by a device. Business rules live in app.validation."""

    id: uuid.UUID
    house_id: uuid.UUID
    record_date: date
    eggs_good: int
    eggs_cracked: int
    eggs_rejected: int
    eggs_dirty: int = 0  # older app versions do not send it
    feed_kg: Decimal
    feed_batch_id: uuid.UUID | None = None
    water_liters: Decimal | None = None
    dead: int
    culled: int
    notes: str = Field(default="", max_length=500)
    # Server version the device last saw; 0 for a record created on the device.
    base_version: int = Field(default=0, ge=0)
    # When the worker saved it on the device.
    client_updated_at: datetime


class RecordOut(ORMModel):
    id: uuid.UUID
    house_id: uuid.UUID
    flock_id: uuid.UUID
    record_date: date
    eggs_good: int
    eggs_cracked: int
    eggs_rejected: int
    eggs_dirty: int
    feed_kg: Decimal
    feed_batch_id: uuid.UUID | None = None
    water_liters: Decimal | None
    dead: int
    culled: int
    notes: str
    version: int
    change_seq: int
    created_by: uuid.UUID
    updated_by: uuid.UUID
    client_updated_at: datetime
    server_updated_at: datetime
    deleted: bool = False


class OwnerRecordOut(RecordOut):
    house_name: str
    created_by_name: str
    updated_by_name: str
    live_birds: int  # at the start of the day
    hdp: float  # hen-day production, %
    feed_per_bird_g: float
    photo_count: int  # egg tray photos for this house and day
    weather: "WeatherOut | None" = None


# ---------- sync ----------


class PushRequest(BaseModel):
    # Raw dicts so one bad record is rejected on its own instead of failing the batch.
    records: list[dict] = Field(max_length=500)


class PushResult(BaseModel):
    id: str
    status: str  # accepted | conflict | rejected
    version: int | None = None
    conflict_id: uuid.UUID | None = None
    errors: dict[str, str] = {}


class PushResponse(BaseModel):
    results: list[PushResult]


class ConflictOut(ORMModel):
    id: uuid.UUID
    record_id: uuid.UUID
    device_record_id: uuid.UUID
    house_id: uuid.UUID
    house_name: str
    record_date: date
    reason: ConflictReason
    status: ConflictStatus
    resolution: ConflictResolution | None
    device_payload: dict
    server_record: RecordOut
    submitted_by: uuid.UUID
    submitted_by_name: str
    created_at: datetime
    # True when the person asking may resolve it now (worker: own conflict within the
    # edit window; owner: after the edit window).
    can_resolve: bool


class PullResponse(BaseModel):
    records: list[RecordOut]
    cursor: int
    has_more: bool
    houses: list[HouseOut]
    conflicts: list[ConflictOut]
    # The worker's own recent health observations, so the phone can show their status.
    observations: list["ObservationOut"]
    # Vaccinations from a week ago until tomorrow, for the "Hari ini" panel.
    vaccinations: list["VaccinationOut"]
    # Medicine to give today (treatments in their giving phase), for the same panel.
    treatments_today: list["TreatmentOut"]
    feed_batches: list["FeedBatchOut"] = Field(default_factory=list)
    weather: list["WeatherOut"] = Field(default_factory=list)
    biosecurity: list["BiosecurityOut"] = Field(default_factory=list)
    anomaly_model: dict | None = None
    alerts: list[dict] = Field(default_factory=list)
    server_today: date
    eggs_per_tray: int
    data_epoch: int = 0


class RecordValues(BaseModel):
    eggs_good: int
    eggs_cracked: int
    eggs_rejected: int
    eggs_dirty: int = 0  # older app versions do not send it
    feed_kg: Decimal
    feed_batch_id: uuid.UUID | None = None
    water_liters: Decimal | None = None
    dead: int
    culled: int
    notes: str = Field(default="", max_length=500)


class ResolveRequest(BaseModel):
    resolution: ConflictResolution
    # The server version shown on screen; refused if the record changed since.
    server_version: int
    # Required for MERGED.
    values: RecordValues | None = None


# ---------- photos ----------


class PhotoOut(ORMModel):
    id: uuid.UUID
    kind: PhotoKind
    house_id: uuid.UUID | None
    record_date: date | None
    tray_category: TrayCategory | None
    label_count: int | None
    observation_id: uuid.UUID | None
    biosecurity_id: uuid.UUID | None = None
    size_bytes: int
    width: int
    height: int
    taken_at: datetime
    uploaded_by: uuid.UUID


# ---------- health observations (UC14) ----------


class ObservationIn(BaseModel):
    """A health observation as sent by a phone. Rules live in app.validation."""

    id: uuid.UUID
    house_id: uuid.UUID
    observed_at: datetime
    symptoms: list[str] = Field(default_factory=list, max_length=20)
    other_symptoms: str = Field(default="", max_length=500)
    affected_count: int | None = None
    notes: str = Field(default="", max_length=1000)


class ObservationPush(BaseModel):
    observations: list[dict] = Field(max_length=100)


class ObservationOut(ORMModel):
    id: uuid.UUID
    house_id: uuid.UUID
    observed_at: datetime
    symptoms: list[str]
    other_symptoms: str
    affected_count: int | None
    notes: str
    status: ObservationStatus
    forwarded_via: ForwardChannel | None
    vet_advice: str
    seen_at: datetime | None
    forwarded_at: datetime | None
    closed_at: datetime | None
    created_by: uuid.UUID
    created_at: datetime


class OwnerObservationOut(ObservationOut):
    house_name: str
    created_by_name: str
    photo_ids: list[uuid.UUID]


class ObservationUpdate(BaseModel):
    vet_advice: str | None = Field(default=None, max_length=2000)
    # The owner may close an observation or reopen it.
    status: Literal[ObservationStatus.SEEN, ObservationStatus.CLOSED] | None = None


class ForwardRequest(BaseModel):
    via: ForwardChannel


class ObservationSummary(BaseModel):
    new_count: int


# ---------- vaccinations (ADR 0003) ----------

VaccinationStatus = Literal["SCHEDULED", "OVERDUE", "DONE"]


class VaccinationCreate(BaseModel):
    house_id: uuid.UUID
    scheduled_date: date
    vaccine_name: str = Field(min_length=1, max_length=100)
    method: VaccineMethod
    notes: str = Field(default="", max_length=500)


class VaccinationUpdate(BaseModel):
    scheduled_date: date | None = None
    vaccine_name: str | None = Field(default=None, min_length=1, max_length=100)
    method: VaccineMethod | None = None
    notes: str | None = Field(default=None, max_length=500)


class VaccinationOut(ORMModel):
    id: uuid.UUID
    house_id: uuid.UUID
    house_name: str
    scheduled_date: date
    vaccine_name: str
    method: VaccineMethod
    notes: str
    status: VaccinationStatus
    done_at: datetime | None
    done_by_name: str | None
    done_note: str


class VaccinationConfirmation(BaseModel):
    """A worker's "done" for a scheduled vaccination, made on the phone (maybe offline)."""

    schedule_id: uuid.UUID
    confirmed_at: datetime
    note: str = Field(default="", max_length=500)


class VaccinationConfirmPush(BaseModel):
    confirmations: list[dict] = Field(max_length=100)


# ---------- treatments (ADR 0003) ----------


class TreatmentCreate(BaseModel):
    house_id: uuid.UUID
    medicine_name: str = Field(min_length=1, max_length=100)
    dose: str = Field(default="", max_length=500)
    start_date: date
    end_date: date
    withdrawal_days: int = Field(ge=0, le=365)
    notes: str = Field(default="", max_length=500)


class TreatmentUpdate(BaseModel):
    medicine_name: str | None = Field(default=None, min_length=1, max_length=100)
    dose: str | None = Field(default=None, max_length=500)
    start_date: date | None = None
    end_date: date | None = None
    withdrawal_days: int | None = Field(default=None, ge=0, le=365)
    notes: str | None = Field(default=None, max_length=500)


class TreatmentOut(ORMModel):
    id: uuid.UUID
    house_id: uuid.UUID
    house_name: str
    medicine_name: str
    dose: str
    start_date: date
    end_date: date
    withdrawal_days: int
    notes: str
    sellable_from: date
    # GIVING (medicine being given), WITHDRAWAL (eggs withheld), FINISHED, or PLANNED.
    phase: Literal["PLANNED", "GIVING", "WITHDRAWAL", "FINISHED"]


# ---------- egg stock (ADR 0003) ----------


class EggStockLine(BaseModel):
    grade: EggGrade
    eggs: int
    kg: float  # estimated from the average egg weight
    sellable: bool


class EggStockOut(BaseModel):
    lines: list[EggStockLine]
    egg_weight_g: int


class EggDisposalIn(BaseModel):
    disposal_date: date
    grade: EggGrade
    quantity: int = Field(gt=0)
    reason: str = Field(default="", max_length=500)


class EggCountIn(BaseModel):
    """The owner counted the real stock of one grade; the difference is recorded."""

    grade: EggGrade
    counted: int = Field(ge=0)
    reason: str = Field(default="", max_length=500)


class StockMovement(BaseModel):
    date: date
    kind: Literal["DISPOSAL", "COUNT", "PURCHASE"]
    item: str
    quantity: Decimal  # negative leaves the stock
    note: str
    by: str


# ---------- buyers and sales (ADR 0003) ----------


class BuyerIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str = Field(default="", max_length=30)
    notes: str = Field(default="", max_length=500)


class BuyerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    notes: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None


class BuyerOut(ORMModel):
    id: uuid.UUID
    name: str
    phone: str
    notes: str
    is_active: bool


class SaleIn(BaseModel):
    sale_date: date
    buyer_id: uuid.UUID
    grade: Literal[EggGrade.GOOD, EggGrade.CRACKED, EggGrade.DIRTY]
    weight_kg: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    price_per_kg: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    # Optional: estimated from the weight when left out.
    quantity: int | None = Field(default=None, gt=0)
    notes: str = Field(default="", max_length=500)


class SaleOut(ORMModel):
    id: uuid.UUID
    sale_date: date
    buyer_id: uuid.UUID
    buyer_name: str
    grade: EggGrade
    quantity: int
    quantity_estimated: bool
    weight_kg: Decimal
    price_per_kg: Decimal
    total: Decimal
    notes: str


class FeedStockOut(BaseModel):
    stock_kg: Decimal
    per_day_kg: Decimal  # average of the last 7 days
    days_left: float | None  # None when no feed was used recently
    low: bool


class FeedPurchaseIn(BaseModel):
    purchase_date: date
    quantity_kg: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    supplier: str = Field(default="", max_length=100)
    price_total: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    notes: str = Field(default="", max_length=500)


class FeedCountIn(BaseModel):
    counted_kg: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    reason: str = Field(default="", max_length=500)


class FeedBatchIn(BaseModel):
    feed_type: str = Field(default="Pakan layer", min_length=1, max_length=100)
    supplier: str = Field(default="", max_length=100)
    batch_code: str = Field(default="", max_length=100)
    received_date: date
    quantity_kg: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    price_total: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    expiry_date: date | None = None
    notes: str = Field(default="", max_length=500)


class FeedBatchOut(ORMModel):
    id: uuid.UUID
    feed_type: str
    supplier: str
    batch_code: str
    received_date: date
    quantity_kg: Decimal
    used_kg: Decimal
    remaining_kg: Decimal
    price_total: Decimal | None
    expiry_date: date | None
    notes: str


class WeatherOut(ORMModel):
    weather_date: date
    temp_max_c: float | None
    temp_min_c: float | None
    humidity_pct: float | None
    rain_mm: float | None


# ---------- biosecurity (UC13) ----------


class BiosecurityIn(BaseModel):
    id: uuid.UUID
    house_id: uuid.UUID | None = None
    activity_type: BiosecurityType
    performed_at: datetime
    product_used: str = Field(default="", max_length=150)
    notes: str = Field(default="", max_length=1000)


class BiosecurityPush(BaseModel):
    activities: list[dict] = Field(max_length=100)


class BiosecurityOut(BaseModel):
    id: uuid.UUID
    house_id: uuid.UUID | None
    house_name: str  # "Seluruh peternakan" when house_id is None
    activity_type: BiosecurityType
    performed_at: datetime
    product_used: str
    notes: str
    created_by: uuid.UUID | None
    created_by_name: str
    photo_ids: list[uuid.UUID] = Field(default_factory=list)
    source: Literal["ACTIVITY", "VACCINATION_SCHEDULE"] = "ACTIVITY"


class DisinfectionStatus(BaseModel):
    house_id: uuid.UUID
    house_name: str
    last_disinfection_at: datetime | None
    days_since_disinfection: int | None


class BiosecurityHistoryOut(BaseModel):
    activities: list[BiosecurityOut]
    disinfection_status: list[DisinfectionStatus]


# ---------- reports (dashboard) ----------


class WeeklyRow(BaseModel):
    house_id: uuid.UUID | None  # None for the whole farm
    house_name: str
    week_start: date
    days: int
    eggs: int
    hen_days: int
    feed_kg: float
    dead: int
    culled: int
    birds_start: int
    hdp: float | None
    fcr: float | None
    mortality_pct: float | None
    feed_per_bird_g: float | None


class WeeklyReport(BaseModel):
    weeks: list[date]
    rows: list[WeeklyRow]
    farm: list[WeeklyRow]
    egg_weight_g: int


class DashboardAlerts(BaseModel):
    feed_low: bool
    feed_days_left: float | None
    withheld_eggs: int
    overdue_vaccinations: int
    vaccinations_today: int
    new_health_reports: int
    open_conflicts: int
    open_anomaly_alerts: list[dict] = Field(default_factory=list)
    active_withdrawals: list[dict] = Field(default_factory=list)
    week_weather: dict | None = None
    anomaly_model: dict | None = None


# ---------- notebook photo (UC5) & voice notes (UC6) ----------


class NotebookDraftOut(ORMModel):
    id: uuid.UUID
    status: str
    drafts_json: list[dict]
    error_message: str
    taken_at: datetime
    created_at: datetime


class VoiceNoteOut(ORMModel):
    id: uuid.UUID
    house_id: uuid.UUID | None
    mime_type: str
    duration_seconds: int | None
    status: str
    transcript: str
    extracted_json: dict
    applied_target: str | None
    error_message: str
    recorded_at: datetime
    created_at: datetime


class VoiceApplyIn(BaseModel):
    target: Literal["DAILY_RECORD", "HEALTH_OBSERVATION"]
