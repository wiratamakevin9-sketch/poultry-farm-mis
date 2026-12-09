"""UC7, UC8, UC9 & UC10 endpoints: anomaly model, alerts inbox, follow-ups, outcomes, PDF."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal
import uuid

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.anomaly_service import (
    farm_alerts_serialized,
    latest_model_for_farm,
    retrain_farm_model,
    serialize_alert,
)
from app.deps import CurrentUser, DbSession, OwnerUser
from app.disease_ranker import DISCLAIMER_ID, DRAFT_BANNER_ID, is_draft_kb, load_knowledge_base
from app.health_pdf import alert_pdf_filename, build_alert_pdf
from app.models import Alert, AlertFollowup, Treatment

router = APIRouter(prefix="/api", tags=["anomaly"])


class AlertUpdateIn(BaseModel):
    status: Literal["NEW", "SEEN", "FORWARDED", "CLOSED"] | None = None
    forwarded_via: Literal["WHATSAPP", "EMAIL", "OTHER"] | None = None
    vet_advice: str | None = Field(default=None, max_length=2000)
    treatment_id: uuid.UUID | None = None


class FollowupIn(BaseModel):
    action: str = Field(min_length=1, max_length=1000)
    actor_name: str = Field(min_length=1, max_length=100)
    performed_at: datetime | None = None


class OutcomeIn(BaseModel):
    outcome_code: str = Field(min_length=1, max_length=60)  # KB code, OTHER, or FALSE_ALARM
    outcome_note: str = Field(default="", max_length=1000)
    close_alert: bool = True


@router.get("/models/anomaly/latest")
def get_latest_anomaly_model(user: CurrentUser, db: DbSession) -> dict:
    """Download the farm's lightweight (< 100 KB) JSON anomaly model for offline evaluation."""
    return latest_model_for_farm(db, user.farm_id)


@router.post("/models/anomaly/retrain")
def retrain_anomaly_model(owner: OwnerUser, db: DbSession) -> dict:
    """Owner-only on-demand retraining of the farm's anomaly detection model."""
    row = retrain_farm_model(db, owner.farm_id, created_by=owner.id)
    db.commit()
    db.refresh(row)
    return {
        "id": str(row.id),
        "version": row.version,
        "method": row.method,
        "trained_at": row.trained_at.isoformat(),
        "metrics": row.metrics_json,
        "model": row.model_json,
    }


@router.get("/conditions")
def get_conditions_catalog(user: CurrentUser) -> dict:
    """Return UC9 knowledge-base catalog & review status (no treatment or dosage text)."""
    kb = load_knowledge_base()
    return {
        "source": kb.get("source", ""),
        "status": kb.get("status", ""),
        "reviewed_by": kb.get("reviewed_by", ""),
        "reviewed_on": kb.get("reviewed_on", ""),
        "disclaimer": DISCLAIMER_ID,
        "draft_notice": DRAFT_BANNER_ID if is_draft_kb(kb) else "",
        "conditions": [
            {
                "code": c["code"],
                "name_id": c["name_id"],
                "category": c["category"],
            }
            for c in kb.get("conditions", [])
        ],
    }


@router.get("/alerts")
def list_alerts(user: CurrentUser, db: DbSession) -> list[dict]:
    """List production anomaly alerts scoped to the user's farm."""
    return farm_alerts_serialized(db, user.farm_id)


@router.get("/alerts/{alert_id}")
def get_alert(alert_id: uuid.UUID, owner: OwnerUser, db: DbSession) -> dict:
    alert = db.get(Alert, alert_id)
    if alert is None or alert.farm_id != owner.farm_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Peringatan tidak ditemukan.")
    if alert.status == "NEW":
        alert.status = "SEEN"
        alert.seen_at = datetime.now(UTC)
        db.commit()
        db.refresh(alert)
    return serialize_alert(db, alert, include_followups=True)


@router.patch("/alerts/{alert_id}")
def update_alert(
    alert_id: uuid.UUID, body: AlertUpdateIn, owner: OwnerUser, db: DbSession
) -> dict:
    alert = db.get(Alert, alert_id)
    if alert is None or alert.farm_id != owner.farm_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Peringatan tidak ditemukan.")
    now = datetime.now(UTC)
    if body.status is not None:
        alert.status = body.status
        if body.status == "SEEN" and alert.seen_at is None:
            alert.seen_at = now
        elif body.status == "FORWARDED" and alert.forwarded_at is None:
            alert.forwarded_at = now
        elif body.status == "CLOSED" and alert.closed_at is None:
            alert.closed_at = now
    if body.forwarded_via is not None:
        alert.forwarded_via = body.forwarded_via
        if alert.status in {"NEW", "SEEN"}:
            alert.status = "FORWARDED"
            alert.forwarded_at = now
    if body.vet_advice is not None:
        alert.vet_advice = body.vet_advice.strip()
    if body.treatment_id is not None:
        tr = db.get(Treatment, body.treatment_id)
        if tr is None or tr.farm_id != owner.farm_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Data pengobatan tidak ditemukan.")
        alert.treatment_id = tr.id
    db.commit()
    db.refresh(alert)
    return serialize_alert(db, alert, include_followups=True)


@router.post("/alerts/{alert_id}/followups", status_code=status.HTTP_201_CREATED)
def add_alert_followup(
    alert_id: uuid.UUID, body: FollowupIn, owner: OwnerUser, db: DbSession
) -> dict:
    alert = db.get(Alert, alert_id)
    if alert is None or alert.farm_id != owner.farm_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Peringatan tidak ditemukan.")
    followup = AlertFollowup(
        alert_id=alert.id,
        farm_id=owner.farm_id,
        action=body.action.strip(),
        actor_name=body.actor_name.strip(),
        performed_at=body.performed_at or datetime.now(UTC),
        created_by=owner.id,
    )
    db.add(followup)
    db.commit()
    db.refresh(alert)
    return serialize_alert(db, alert, include_followups=True)


@router.post("/alerts/{alert_id}/outcome")
def record_alert_outcome(
    alert_id: uuid.UUID, body: OutcomeIn, owner: OwnerUser, db: DbSession
) -> dict:
    """UC10 -> UC7 feedback loop: record vet-confirmed outcome and trigger anomaly model retrain."""
    alert = db.get(Alert, alert_id)
    if alert is None or alert.farm_id != owner.farm_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Peringatan tidak ditemukan.")

    kb_codes = {c["code"] for c in load_knowledge_base().get("conditions", [])}
    valid_codes = kb_codes | {"OTHER", "FALSE_ALARM"}
    if body.outcome_code not in valid_codes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Kode hasil konfirmasi tidak valid.")

    alert.outcome_code = body.outcome_code
    alert.outcome_note = body.outcome_note.strip()
    if body.close_alert:
        alert.status = "CLOSED"
        alert.closed_at = datetime.now(UTC)
    db.flush()

    # Retrain UC7 model using updated outcome labels (feedback loop)
    new_model = retrain_farm_model(db, owner.farm_id, created_by=owner.id)
    db.commit()
    db.refresh(alert)
    data = serialize_alert(db, alert, include_followups=True)
    data["retrained_model_version"] = new_model.version
    return data


@router.get("/alerts/{alert_id}/pdf")
def get_alert_pdf(alert_id: uuid.UUID, owner: OwnerUser, db: DbSession) -> Response:
    alert = db.get(Alert, alert_id)
    if alert is None or alert.farm_id != owner.farm_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Peringatan tidak ditemukan.")
    pdf_bytes = build_alert_pdf(db, alert)
    filename = alert_pdf_filename(db, alert)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
